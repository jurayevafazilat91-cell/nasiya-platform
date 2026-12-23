import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { customers, payments, portalTokens, tenantSlugs, tenants } from "@/db/schema";
import { env } from "@/lib/env";
import { db, withContext } from "@/server/db";
import { customerAgreements, scheduleOf } from "@/server/services/agreements";
import { audit, inTenant, outer, requireId, ServiceError } from "@/server/services/context";
import { liveCustomer } from "@/server/services/customers";
import { loadSettings } from "@/server/services/settings";
import type { Membership } from "@/server/services/tenancy";

// Customer portal (PRD H, DECISIONS D-005): a link with a 128-bit token, only its SHA-256 stored.
// Opening it asks for the last four digits of the customer's phone; every fifth miss locks it for
// 15 minutes and the twentieth revokes it, so the 10 000 possible digits cannot be walked through.

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const MAX_ATTEMPTS = 5;
const MAX_FAILURES = 20;
const LOCK_MS = 15 * 60_000;
export const PORTAL_COOKIE = "nasiya_portal";
export const PORTAL_DAYS = 30;

// A new link replaces the customer's previous ones.
export async function issuePortalLink(actor: Membership, customerId: string) {
  requireId(customerId);
  return inTenant(actor, async (tx) => {
    const [c] = await tx.select({ id: customers.id }).from(customers).where(and(eq(customers.id, customerId), liveCustomer));
    if (!c) throw new ServiceError("notFound");
    await tx.update(portalTokens).set({ revokedAt: new Date() }).where(and(eq(portalTokens.customerId, customerId), isNull(portalTokens.revokedAt)));
    const token = randomBytes(16).toString("base64url");
    await tx.insert(portalTokens).values({ tenantId: actor.tenant.id, customerId, tokenHash: hash(token), createdBy: actor.userId });
    await audit(tx, actor, { action: "portal.issue", objectType: "customer", objectId: customerId });
    return { path: `/p/${actor.tenant.slug}/${token}` };
  });
}

export async function revokePortalLinks(actor: Membership, customerId: string) {
  requireId(customerId);
  return inTenant(actor, async (tx) => {
    await tx.update(portalTokens).set({ revokedAt: new Date() }).where(and(eq(portalTokens.customerId, customerId), isNull(portalTokens.revokedAt)));
    await audit(tx, actor, { action: "portal.revoke", objectType: "customer", objectId: customerId });
  });
}

async function tenantOf(slug: string) {
  const [row] = await db.select({ tenantId: tenantSlugs.tenantId }).from(tenantSlugs).where(eq(tenantSlugs.slug, slug));
  return row?.tenantId ?? null;
}

// The cookie proves the phone check passed for this token: "<tokenId>.<expiry>.<hmac>".
const sign = (payload: string) => createHmac("sha256", env.BETTER_AUTH_SECRET).update(`portal:${payload}`).digest("base64url");
const cookieFor = (tokenId: string) => {
  const payload = `${tokenId}.${Date.now() + PORTAL_DAYS * 86_400_000}`;
  return `${payload}.${sign(payload)}`;
};
function cookieTokenId(cookie: string | undefined) {
  const [id, exp, mac] = cookie?.split(".") ?? [];
  if (!id || !exp || !mac || Number(exp) < Date.now()) return null;
  const expected = Buffer.from(sign(`${id}.${exp}`));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given) ? id : null;
}

export type PortalCheck = { ok: true; cookie: string } | { ok: false; error: "invalid" | "locked" | "wrongPhone" };

// Unknown, revoked or foreign tokens all look the same ("invalid").
export async function verifyPortal(slug: string, token: string, last4: string): Promise<PortalCheck> {
  const tenantId = await tenantOf(slug);
  if (!tenantId || !/^[A-Za-z0-9_-]{22}$/.test(token)) return { ok: false, error: "invalid" };
  return withContext({ tenantId }, async (tx) => {
    const [row] = await tx
      .select({ id: portalTokens.id, revokedAt: portalTokens.revokedAt, lockedUntil: portalTokens.lockedUntil, failedAttempts: portalTokens.failedAttempts, phone: customers.phone })
      .from(portalTokens)
      .innerJoin(customers, eq(customers.id, portalTokens.customerId))
      .where(eq(portalTokens.tokenHash, hash(token)))
      .for("update", { of: portalTokens });
    if (!row || row.revokedAt) return { ok: false, error: "invalid" } as const;
    if (row.lockedUntil && row.lockedUntil > new Date()) return { ok: false, error: "locked" } as const;
    if (!/^\d{4}$/.test(last4) || row.phone.slice(-4) !== last4) {
      const attempts = row.failedAttempts + 1;
      const revoke = attempts >= MAX_FAILURES;
      const lock = attempts % MAX_ATTEMPTS === 0;
      await tx
        .update(portalTokens)
        .set({ failedAttempts: attempts, lockedUntil: lock ? new Date(Date.now() + LOCK_MS) : null, revokedAt: revoke ? new Date() : null })
        .where(eq(portalTokens.id, row.id));
      return { ok: false, error: revoke ? "invalid" : lock ? "locked" : "wrongPhone" } as const;
    }
    await tx.update(portalTokens).set({ failedAttempts: 0, lockedUntil: null, lastUsedAt: new Date() }).where(eq(portalTokens.id, row.id));
    return { ok: true, cookie: cookieFor(row.id) } as const;
  });
}

// What the customer sees: their agreements, schedules and payments; no notes or costs.
export async function portalView(slug: string, token: string, cookie: string | undefined) {
  const tenantId = await tenantOf(slug);
  const tokenId = cookieTokenId(cookie);
  if (!tenantId || !tokenId) return null;
  return withContext({ tenantId }, async (tx) => {
    const [row] = await tx
      .select({ customerId: portalTokens.customerId, fullName: customers.fullName, revokedAt: portalTokens.revokedAt })
      .from(portalTokens)
      .innerJoin(customers, eq(customers.id, portalTokens.customerId))
      .where(and(eq(portalTokens.id, tokenId), eq(portalTokens.tokenHash, hash(token))));
    if (!row || row.revokedAt) return null;
    const [store] = await tx.select({ name: tenants.name }).from(tenants);
    const settings = await loadSettings(tx);
    const list = await customerAgreements(tx, row.customerId);
    // One query at a time: a transaction is one connection.
    const details = [];
    for (const a of list) {
      details.push({
        ...a,
        schedule: await scheduleOf(tx, a.id),
        payments: await tx
          .select({ number: payments.number, amount: payments.amount, receivedAt: payments.receivedAt, reversed: sql<boolean>`exists (select 1 from payment_reversals r where r.payment_id = ${outer(payments.id)})` })
          .from(payments)
          .where(eq(payments.agreementId, a.id))
          .orderBy(desc(payments.receivedAt)),
      });
    }
    return { store: { name: store.name, phone: settings.phone, address: settings.address, telegram: settings.telegram }, customer: { fullName: row.fullName }, agreements: details };
  });
}
