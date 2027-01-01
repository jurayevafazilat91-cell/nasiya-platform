import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { auditLogs, memberships, tenantSlugs, tenants } from "@/db/schema";
import { db, pgError, type Tx, withContext } from "@/server/db";

export class SlugTakenError extends Error {
  constructor() {
    super("slug taken");
  }
}

export async function isSlugTaken(slug: string) {
  const rows = await db.select({ slug: tenantSlugs.slug }).from(tenantSlugs).where(eq(tenantSlugs.slug, slug)).limit(1);
  return rows.length > 0;
}

// PRD A-2: tenant, slug and the creator's membership, all or nothing. The creator is the store's only
// seller (DECISIONS D-029; memberships_one_active_key).
export async function createTenantForOwner(input: { userId: string; storeName: string; slug: string }) {
  const tenantId = randomUUID();
  try {
    await withContext({ tenantId, userId: input.userId }, async (tx) => {
      await tx.insert(tenants).values({ id: tenantId, name: input.storeName });
      await tx.insert(tenantSlugs).values({ slug: input.slug, tenantId });
      await tx.insert(memberships).values({ tenantId, userId: input.userId });
      await tx.insert(auditLogs).values({
        tenantId,
        actorUserId: input.userId,
        action: "tenant.create",
        objectType: "tenant",
        objectId: tenantId,
        diff: { name: input.storeName, slug: input.slug },
      });
    });
  } catch (e) {
    const pg = pgError(e);
    if (pg?.code === "23505" && pg.constraint === "tenant_slugs_pkey") throw new SlugTakenError();
    throw e;
  }
  return { tenantId, slug: input.slug };
}

// Tenants the user is an active member of (RLS policy member_of), for choosing where to go.
export function listMyTenants(userId: string) {
  return withContext({ userId }, (tx) =>
    tx
      .select({ id: tenants.id, name: tenants.name, slug: tenantSlugs.slug })
      .from(tenants)
      .innerJoin(tenantSlugs, eq(tenantSlugs.tenantId, tenants.id))
      .orderBy(tenants.createdAt),
  );
}

// The store's only seller (D-029), for what comes from the store's own Telegram chat and not from a session.
export async function sellerOf(tx: Tx): Promise<Membership | null> {
  const [row] = await tx
    .select({ userId: memberships.userId, tenant: { id: tenants.id, name: tenants.name, slug: tenantSlugs.slug } })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .innerJoin(tenantSlugs, eq(tenantSlugs.tenantId, tenants.id))
    .where(eq(memberships.status, "active"));
  return row ?? null;
}

export type Membership = NonNullable<Awaited<ReturnType<typeof getMembership>>>;

// The user's active membership in the tenant behind `slug`, or null (unknown slug or not a member).
export async function getMembership(userId: string, slug: string) {
  const [entry] = await db.select().from(tenantSlugs).where(eq(tenantSlugs.slug, slug)).limit(1);
  if (!entry) return null;
  return withContext({ tenantId: entry.tenantId, userId }, async (tx) => {
    const [tenant] = await tx
      .select({ id: tenants.id, name: tenants.name })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(and(eq(memberships.tenantId, entry.tenantId), eq(memberships.userId, userId), eq(memberships.status, "active")));
    return tenant ? { tenant: { ...tenant, slug }, userId } : null;
  });
}
