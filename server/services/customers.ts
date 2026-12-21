import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { agreements, creditEntries, customers, outbox, payments, portalTokens, refunds, sales } from "@/db/schema";
import type { Permission } from "@/server/authz/permissions";
import type { Tx } from "@/server/db";
import { customerAgreements } from "@/server/services/agreements";
import { audit, ensure, inScope, inTenant, outer, requireId, ServiceError } from "@/server/services/context";
import { contains } from "@/server/services/catalog";
import type { Membership } from "@/server/services/tenancy";

// Customer CRM (PRD D-1…D-5): minimum data, duplicate warnings, human-confirmed merge.

export const CUSTOMER_READERS: Permission[] = ["customer.create", "customer.edit", "sale.create", "payment.record", "payment.reverse", "agreement.create", "report.full"];

export type CustomerInput = {
  fullName: string;
  phone: string;
  phone2: string | null;
  address: string | null;
  notes: string | null;
  consent: { telegram: boolean; sms: boolean };
};

// D-5: roles without customer.edit see only the last four digits.
export const maskPhone = (d: string) => `+${d.slice(0, 3)} •• ••• ${d.slice(8, 10)} ${d.slice(10)}`;
const shownPhone = (actor: Membership, phone: string) => (actor.permissions.has("customer.edit") ? phone : maskPhone(phone));

export async function listCustomers(actor: Membership, filter: { q?: string } = {}) {
  ensure(actor, ...CUSTOMER_READERS);
  return inTenant(actor, async (tx) => {
    const q = filter.q?.trim();
    const digits = q?.replace(/\D/g, "") ?? "";
    const match = q ? or(ilike(customers.fullName, contains(q)), digits.length >= 4 ? sql`${customers.phone} like ${`%${digits}%`}` : undefined) : undefined;
    const rows = await tx
      .select({
        id: customers.id,
        fullName: customers.fullName,
        phone: customers.phone,
        createdAt: customers.createdAt,
        openAgreements: sql<number>`(select count(*)::int from installment_agreements a where a.customer_id = ${outer(customers.id)} and a.status in ('pending', 'active', 'disputed'))`,
      })
      .from(customers)
      .where(and(isNull(customers.mergedIntoId), match))
      .orderBy(desc(customers.createdAt))
      .limit(200);
    return rows.map((r) => ({ ...r, phone: shownPhone(actor, r.phone) }));
  });
}

export async function creditBalance(tx: Tx, customerId: string): Promise<bigint> {
  const [row] = await tx.select({ total: sql<string>`coalesce(sum(${creditEntries.amount}), 0)` }).from(creditEntries).where(eq(creditEntries.customerId, customerId));
  return BigInt(row.total);
}

export async function getCustomer(actor: Membership, id: string) {
  ensure(actor, ...CUSTOMER_READERS);
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [customer] = await tx.select().from(customers).where(eq(customers.id, id));
    if (!customer) throw new ServiceError("notFound");
    const recentSales = await tx
      .select({ id: sales.id, number: sales.number, type: sales.type, status: sales.status, total: sales.total, createdAt: sales.createdAt })
      .from(sales)
      .where(and(eq(sales.customerId, id), inScope(actor, sales.branchId)))
      .orderBy(desc(sales.createdAt))
      .limit(20);
    return {
      ...customer,
      phone: shownPhone(actor, customer.phone),
      phone2: customer.phone2 && shownPhone(actor, customer.phone2),
      rawPhone: actor.permissions.has("customer.edit") ? customer.phone : null,
      credit: await creditBalance(tx, id),
      sales: recentSales,
      agreements: await customerAgreements(tx, id, actor),
    };
  });
}

async function findDuplicates(tx: Tx, phones: string[], exceptId?: string) {
  const rows = await tx
    .select({ id: customers.id, fullName: customers.fullName, phone: customers.phone })
    .from(customers)
    .where(and(isNull(customers.mergedIntoId), or(inArray(customers.phone, phones), inArray(customers.phone2, phones))));
  return rows.filter((r) => r.id !== exceptId);
}

// D-2: a customer with the same phone is shown to the user, who confirms before a second profile
// is created. Nothing is merged automatically.
export async function createCustomer(actor: Membership, input: CustomerInput, confirmDuplicate = false) {
  ensure(actor, "customer.create");
  return inTenant(actor, async (tx) => {
    const duplicates = await findDuplicates(tx, [input.phone, input.phone2].filter((p): p is string => !!p));
    if (duplicates.length && !confirmDuplicate) {
      return { duplicates: duplicates.map((d) => ({ ...d, phone: shownPhone(actor, d.phone) })) };
    }
    const [c] = await tx.insert(customers).values({ tenantId: actor.tenant.id, ...input, createdBy: actor.userId }).returning({ id: customers.id });
    // Field names only: the audit log is not a second copy of personal data.
    await audit(tx, actor, { action: "customer.create", objectType: "customer", objectId: c.id, diff: { duplicateConfirmed: duplicates.length > 0 } });
    return { id: c.id };
  });
}

export async function updateCustomer(actor: Membership, id: string, input: CustomerInput) {
  ensure(actor, "customer.edit");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [before] = await tx.select().from(customers).where(eq(customers.id, id)).for("update");
    if (!before || before.mergedIntoId) throw new ServiceError("notFound");
    await tx.update(customers).set(input).where(eq(customers.id, id));
    const changed = (Object.keys(input) as (keyof CustomerInput)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(input[k]));
    await audit(tx, actor, { action: "customer.update", objectType: "customer", objectId: id, diff: { changed } });
  });
}

// Pairs that share a phone number, for the merge screen.
export async function duplicateGroups(actor: Membership) {
  ensure(actor, "customer.merge");
  return inTenant(actor, async (tx) => {
    const rows = await tx
      .select({ id: customers.id, fullName: customers.fullName, phone: customers.phone, createdAt: customers.createdAt })
      .from(customers)
      .where(and(isNull(customers.mergedIntoId), sql`${customers.phone} in (select phone from customers where merged_into_id is null group by phone having count(*) > 1)`))
      .orderBy(asc(customers.phone), asc(customers.createdAt));
    const groups = new Map<string, typeof rows>();
    for (const r of rows) groups.set(r.phone, [...(groups.get(r.phone) ?? []), r]);
    return [...groups.values()];
  });
}

// D-3 / USER_FLOWS 10: everything of `fromId` moves to `intoId`; `fromId` becomes a tombstone.
export async function mergeCustomers(actor: Membership, fromId: string, intoId: string) {
  ensure(actor, "customer.merge");
  requireId(fromId);
  requireId(intoId);
  if (fromId === intoId) throw new ServiceError("sameCustomer");
  return inTenant(actor, async (tx) => {
    // Lock both profiles in a fixed order so two opposite merges cannot deadlock.
    const both = await tx.select().from(customers).where(inArray(customers.id, [fromId, intoId].sort())).orderBy(asc(customers.id)).for("update");
    if (both.length !== 2 || both.some((c) => c.mergedIntoId)) throw new ServiceError("notFound");
    // A portal link of the merged profile must not open the surviving one's agreements.
    await tx.update(portalTokens).set({ revokedAt: new Date() }).where(and(eq(portalTokens.customerId, fromId), isNull(portalTokens.revokedAt)));
    const moved: Record<string, number> = {};
    for (const [name, table] of Object.entries({ sales, agreements, payments, creditEntries, refunds, portalTokens, outbox })) {
      const rows = await tx.update(table).set({ customerId: intoId }).where(eq(table.customerId, fromId)).returning({ customerId: table.customerId });
      moved[name] = rows.length;
    }
    await tx.update(customers).set({ mergedIntoId: intoId }).where(eq(customers.id, fromId));
    await audit(tx, actor, { action: "customer.merge", objectType: "customer", objectId: intoId, diff: { from: fromId, into: intoId, moved } });
    return moved;
  });
}
