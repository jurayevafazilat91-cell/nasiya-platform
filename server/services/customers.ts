import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { agreements, creditEntries, customers, outbox, payments, portalTokens, refunds, sales } from "@/db/schema";
import type { Tx } from "@/server/db";
import { customerAgreements } from "@/server/services/agreements";
import { audit, inTenant, LIST_LIMIT, outer, requireId, ServiceError } from "@/server/services/context";
import { contains } from "@/server/services/catalog";
import type { Membership } from "@/server/services/tenancy";

// Customer CRM (PRD D-1…D-5): minimum data, duplicate warnings, human-confirmed merge.

export type CustomerInput = {
  fullName: string;
  phone: string;
  phone2: string | null;
  address: string | null;
  notes: string | null;
  consent: { telegram: boolean; sms: boolean };
};

// A profile in use: neither merged into another one nor deleted by the seller.
export const liveCustomer = and(isNull(customers.mergedIntoId), isNull(customers.removedAt));

export async function listCustomers(actor: Membership, filter: { q?: string } = {}) {
  return inTenant(actor, (tx) => {
    const q = filter.q?.trim();
    const digits = q?.replace(/\D/g, "") ?? "";
    const match = q ? or(ilike(customers.fullName, contains(q)), ...(digits.length >= 4 ? [ilike(customers.phone, `%${digits}%`), ilike(customers.phone2, `%${digits}%`)] : [])) : undefined;
    return tx
      .select({
        id: customers.id,
        fullName: customers.fullName,
        phone: customers.phone,
        createdAt: customers.createdAt,
        openAgreements: sql<number>`(select count(*)::int from installment_agreements a where a.customer_id = ${outer(customers.id)} and a.status in ('pending', 'active', 'disputed'))`,
      })
      .from(customers)
      .where(and(liveCustomer, match))
      .orderBy(desc(customers.createdAt))
      .limit(LIST_LIMIT);
  });
}

export async function creditBalance(tx: Tx, customerId: string): Promise<bigint> {
  const [row] = await tx.select({ total: sql<string>`coalesce(sum(${creditEntries.amount}), 0)` }).from(creditEntries).where(eq(creditEntries.customerId, customerId));
  return BigInt(row.total);
}

export async function getCustomer(actor: Membership, id: string) {
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [customer] = await tx.select().from(customers).where(eq(customers.id, id));
    if (!customer) throw new ServiceError("notFound");
    const recentSales = await tx
      .select({ id: sales.id, number: sales.number, type: sales.type, status: sales.status, total: sales.total, createdAt: sales.createdAt })
      .from(sales)
      .where(eq(sales.customerId, id))
      .orderBy(desc(sales.createdAt))
      .limit(20);
    return {
      ...customer,
      credit: await creditBalance(tx, id),
      sales: recentSales,
      agreements: await customerAgreements(tx, id),
    };
  });
}

async function findDuplicates(tx: Tx, phones: string[], exceptId?: string) {
  const rows = await tx
    .select({ id: customers.id, fullName: customers.fullName, phone: customers.phone })
    .from(customers)
    .where(and(liveCustomer, or(inArray(customers.phone, phones), inArray(customers.phone2, phones))));
  return rows.filter((r) => r.id !== exceptId);
}

// D-2: a customer with the same phone is shown to the user, who confirms before a second profile
// is created. Nothing is merged automatically.
export async function createCustomer(actor: Membership, input: CustomerInput, confirmDuplicate = false) {
  return inTenant(actor, async (tx) => {
    const duplicates = await findDuplicates(tx, [input.phone, input.phone2].filter((p): p is string => !!p));
    if (duplicates.length && !confirmDuplicate) return { duplicates };
    const [c] = await tx.insert(customers).values({ tenantId: actor.tenant.id, ...input, createdBy: actor.userId }).returning({ id: customers.id });
    // Field names only: the audit log is not a second copy of personal data.
    await audit(tx, actor, { action: "customer.create", objectType: "customer", objectId: c.id, diff: { duplicateConfirmed: duplicates.length > 0 } });
    return { id: c.id };
  });
}

export async function updateCustomer(actor: Membership, id: string, input: CustomerInput) {
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [before] = await tx.select().from(customers).where(eq(customers.id, id)).for("update");
    if (!before || before.mergedIntoId || before.removedAt) throw new ServiceError("notFound");
    await tx.update(customers).set(input).where(eq(customers.id, id));
    const changed = (Object.keys(input) as (keyof CustomerInput)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(input[k]));
    await audit(tx, actor, { action: "customer.update", objectType: "customer", objectId: id, diff: { changed } });
  });
}

// Pairs that share a phone number, for the merge screen.
export async function duplicateGroups(actor: Membership) {
  return inTenant(actor, async (tx) => {
    const rows = await tx
      .select({ id: customers.id, fullName: customers.fullName, phone: customers.phone, createdAt: customers.createdAt })
      .from(customers)
      .where(and(liveCustomer, sql`${customers.phone} in (select phone from customers where merged_into_id is null and removed_at is null group by phone having count(*) > 1)`))
      .orderBy(asc(customers.phone), asc(customers.createdAt));
    const groups = new Map<string, typeof rows>();
    for (const r of rows) groups.set(r.phone, [...(groups.get(r.phone) ?? []), r]);
    return [...groups.values()];
  });
}

// D-3 / USER_FLOWS 10: everything of `fromId` moves to `intoId`; `fromId` becomes a tombstone.
export async function mergeCustomers(actor: Membership, fromId: string, intoId: string) {
  requireId(fromId);
  requireId(intoId);
  if (fromId === intoId) throw new ServiceError("sameCustomer");
  return inTenant(actor, async (tx) => {
    // First the documents, as a cancellation, a payment, a reversal and the daily job lock theirs before the customer; the other
    // order deadlocks with them. "no key" lets a bank check go on: its marks only refer to the payments.
    for (const table of [sales, agreements, payments, outbox]) await tx.select({ id: table.id }).from(table).where(eq(table.customerId, fromId)).orderBy(asc(table.id)).for("no key update");
    // Lock both profiles in a fixed order so two opposite merges cannot deadlock.
    const both = await tx.select().from(customers).where(inArray(customers.id, [fromId, intoId].sort())).orderBy(asc(customers.id)).for("update");
    if (both.length !== 2 || both.some((c) => c.mergedIntoId || c.removedAt)) throw new ServiceError("notFound");
    // A portal link or a Telegram chat of the merged profile must not open the surviving one's agreements.
    await tx.update(portalTokens).set({ revokedAt: new Date() }).where(and(eq(portalTokens.customerId, fromId), isNull(portalTokens.revokedAt)));
    const moved: Record<string, number> = {};
    for (const [name, table] of Object.entries({ sales, agreements, payments, creditEntries, refunds, portalTokens, outbox })) {
      const rows = await tx.update(table).set({ customerId: intoId }).where(eq(table.customerId, fromId)).returning({ customerId: table.customerId });
      moved[name] = rows.length;
    }
    await tx.update(customers).set({ mergedIntoId: intoId, telegramChatId: null }).where(eq(customers.id, fromId));
    await audit(tx, actor, { action: "customer.merge", objectType: "customer", objectId: intoId, diff: { from: fromId, into: intoId, moved } });
    return moved;
  });
}

// The seller deletes a customer. Without sales the profile is erased; otherwise it is only hidden,
// because receipts, contracts and reports keep pointing at it. Refused while money is open.
export async function deleteCustomer(actor: Membership, id: string) {
  requireId(id);
  return inTenant(actor, async (tx) => {
    // The lock makes a sale to this customer wait (sales.ts locks the profile it sells to).
    const [c] = await tx.select({ id: customers.id }).from(customers).where(and(eq(customers.id, id), liveCustomer)).for("update");
    if (!c) throw new ServiceError("notFound");
    if ((await customerAgreements(tx, id)).some((a) => a.view !== "completed")) throw new ServiceError("customerHasDebt");
    if ((await creditBalance(tx, id)) !== 0n) throw new ServiceError("customerHasCredit");
    // Agreements, payments, credit and refunds all start with a sale.
    const [sale] = await tx.select({ id: sales.id }).from(sales).where(eq(sales.customerId, id)).limit(1);
    const [merged] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.mergedIntoId, id)).limit(1);
    const erased = !sale && !merged;
    if (erased) {
      await tx.delete(portalTokens).where(eq(portalTokens.customerId, id));
      await tx.delete(customers).where(eq(customers.id, id));
    } else {
      await tx.update(portalTokens).set({ revokedAt: new Date() }).where(and(eq(portalTokens.customerId, id), isNull(portalTokens.revokedAt)));
      await tx.update(customers).set({ removedAt: new Date(), telegramChatId: null }).where(eq(customers.id, id));
    }
    await audit(tx, actor, { action: "customer.delete", objectType: "customer", objectId: id, diff: { erased } });
    return { erased };
  });
}
