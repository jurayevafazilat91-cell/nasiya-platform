import { and, asc, desc, eq, ilike, inArray, or, type SQL, sql } from "drizzle-orm";
import { agreements, customers, payments, productVariants, products, saleItems, scheduleItems } from "@/db/schema";
import { businessDate } from "@/lib/dates";
import { itemStatus } from "@/lib/installments";
import { sum } from "@/lib/money";
import type { Tx } from "@/server/db";
import { contains } from "@/server/services/catalog";
import { audit, inTenant, LIST_LIMIT, outer, requireId, ServiceError } from "@/server/services/context";
import type { Membership } from "@/server/services/tenancy";

// Installment agreements (PRD E, USER_FLOWS 6). Terms and schedule are written once by
// completeSale and never updated (column grants, check_agreement_schedule); what changes is status.

const toBig = (v: unknown) => BigInt(v as string);

// Net amount paid on a schedule item: allocations of payments that were not reversed (FI-4).
// Built from SQL so lists and reports compute it in the database, the same way everywhere.
export const paidOf = (itemId: SQL) =>
  sql`coalesce((select sum(pa.amount) from payment_allocations pa where pa.item_id = ${itemId} and not exists (select 1 from payment_reversals r where r.payment_id = pa.payment_id)), 0)`;
export const itemPaid = paidOf(outer(scheduleItems.id)).mapWith(toBig);
export const agreementPaid = sql`(select coalesce(sum(${paidOf(sql`si.id`)}), 0) from installment_schedule_items si where si.agreement_id = ${outer(agreements.id)})`.mapWith(toBig);
// What is still open on items due before `day`.
export const agreementOverdue = (day: string | SQL) =>
  sql`(select coalesce(sum(si.amount - ${paidOf(sql`si.id`)}), 0) from installment_schedule_items si where si.agreement_id = ${outer(agreements.id)} and si.due_date < ${day})`.mapWith(toBig);
// The oldest date with something still to pay.
export const nextDue = sql<string | null>`(select min(si.due_date) from installment_schedule_items si where si.agreement_id = ${outer(agreements.id)} and si.amount > ${paidOf(sql`si.id`)})`;

export type AgreementView = "pending" | "active" | "overdue" | "completed" | "disputed" | "cancelled";

// What the seller sees: an active agreement is "completed" once fully paid and "overdue" while any past
// due item is open (PRD E-6).
export const viewStatus = (a: { status: string; total: bigint; paid: bigint; overdue: bigint }): AgreementView =>
  a.status !== "active" ? (a.status as AgreementView) : a.paid >= a.total ? "completed" : a.overdue > 0n ? "overdue" : "active";

const matching = (q = "") => {
  const text = q.trim();
  return text ? or(ilike(customers.fullName, contains(text)), /^\d{1,9}$/.test(text) ? eq(agreements.number, Number(text)) : undefined) : undefined;
};

// How many agreements each view has, all of them, not only the rows a list shows.
export async function countAgreements(actor: Membership, q?: string) {
  const row = { status: agreements.status, total: agreements.total, paid: agreementPaid, overdue: agreementOverdue(businessDate()) };
  const rows = await inTenant(actor, (tx) => tx.select(row).from(agreements).innerJoin(customers, eq(customers.id, agreements.customerId)).where(matching(q)));
  const counts: Record<AgreementView | "all", number> = { all: rows.length, pending: 0, active: 0, overdue: 0, completed: 0, disputed: 0, cancelled: 0 };
  for (const r of rows) counts[viewStatus(r)]++;
  return counts;
}

export async function listAgreements(actor: Membership, filter: { q?: string; view?: AgreementView | "all" } = {}) {
  const today = businessDate();
  const byView: Record<string, SQL | undefined> = {
    pending: eq(agreements.status, "pending"),
    disputed: eq(agreements.status, "disputed"),
    cancelled: eq(agreements.status, "cancelled"),
    active: and(eq(agreements.status, "active"), sql`${agreementPaid} < ${agreements.total}`, sql`${agreementOverdue(today)} = 0`),
    overdue: and(eq(agreements.status, "active"), sql`${agreementOverdue(today)} > 0`),
    completed: and(eq(agreements.status, "active"), sql`${agreementPaid} >= ${agreements.total}`),
  };
  return inTenant(actor, async (tx) => {
    const rows = await tx
      .select({
        id: agreements.id,
        number: agreements.number,
        status: agreements.status,
        total: agreements.total,
        createdAt: agreements.createdAt,
        customerId: agreements.customerId,
        customerName: customers.fullName,
        paid: agreementPaid,
        overdue: agreementOverdue(today),
        nextDue,
      })
      .from(agreements)
      .innerJoin(customers, eq(customers.id, agreements.customerId))
      .where(
        and(
          matching(filter.q),
          filter.view && filter.view !== "all" ? byView[filter.view] : undefined,
        ),
      )
      .orderBy(desc(agreements.createdAt))
      .limit(LIST_LIMIT);
    return rows.map((r) => ({ ...r, view: viewStatus(r) }));
  });
}

// Schedule with the amount paid and the status of each item.
export async function scheduleOf(tx: Tx, agreementId: string, today = businessDate()) {
  const items = await tx
    .select({ id: scheduleItems.id, seq: scheduleItems.seq, dueDate: scheduleItems.dueDate, amount: scheduleItems.amount, paid: itemPaid })
    .from(scheduleItems)
    .where(eq(scheduleItems.agreementId, agreementId))
    .orderBy(asc(scheduleItems.seq));
  return items.map((i) => ({ ...i, status: itemStatus(i, today) }));
}

export async function getAgreement(actor: Membership, id: string) {
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [a] = await tx
      .select({ agreement: agreements, customerName: customers.fullName, customerPhone: customers.phone })
      .from(agreements)
      .innerJoin(customers, eq(customers.id, agreements.customerId))
      .where(eq(agreements.id, id));
    if (!a) throw new ServiceError("notFound");
    const today = businessDate();
    const schedule = await scheduleOf(tx, id, today);
    const lines = await tx
      .select({ name: products.name, variant: productVariants.name, serial: saleItems.serial, qty: saleItems.qty, lineTotal: saleItems.lineTotal })
      .from(saleItems)
      .innerJoin(productVariants, eq(productVariants.id, saleItems.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(eq(saleItems.saleId, a.agreement.saleId));
    const paymentRows = await tx
      .select({
        id: payments.id,
        number: payments.number,
        amount: payments.amount,
        method: payments.method,
        receivedAt: payments.receivedAt,
        reversed: sql<boolean>`exists (select 1 from payment_reversals r where r.payment_id = ${outer(payments.id)})`,
      })
      .from(payments)
      .where(eq(payments.agreementId, id))
      .orderBy(desc(payments.receivedAt));
    const paid = sum(schedule.map((i) => i.paid));
    const overdue = sum(schedule.filter((i) => i.status === "overdue").map((i) => i.amount - i.paid));
    const totals = { total: a.agreement.total, paid, remaining: a.agreement.total - paid, overdue };
    return { ...a, schedule, lines, payments: paymentRows, ...totals, view: viewStatus({ status: a.agreement.status, ...totals }) };
  });
}

async function lockAgreement(tx: Tx, id: string) {
  requireId(id);
  const [a] = await tx.select().from(agreements).where(eq(agreements.id, id)).for("update");
  if (!a) throw new ServiceError("notFound");
  return a;
}

// USER_FLOWS 6: the customer has read the contract (and any PQ-294 warnings were explained).
export async function confirmAgreement(actor: Membership, id: string, warningsExplained: boolean) {
  return inTenant(actor, async (tx) => {
    const a = await lockAgreement(tx, id);
    if (a.status !== "pending") throw new ServiceError("agreementNotPending");
    if (a.warnings.length > 0 && !warningsExplained) throw new ServiceError("warningsNotExplained");
    await tx
      .update(agreements)
      .set({ status: "active", acknowledgedAt: new Date(), acknowledgedBy: actor.userId, warningsExplained: a.warnings.length > 0 })
      .where(eq(agreements.id, id));
    await audit(tx, actor, { action: "agreement.confirm", objectType: "agreement", objectId: id, diff: { warnings: a.warnings } });
  });
}

// A dispute pauses nothing in the ledger; it marks the agreement for attention.
export async function setDisputed(actor: Membership, id: string, disputed: boolean) {
  return inTenant(actor, async (tx) => {
    const a = await lockAgreement(tx, id);
    if (a.status !== (disputed ? "active" : "disputed")) throw new ServiceError("agreementNotActive");
    await tx.update(agreements).set({ status: disputed ? "disputed" : "active" }).where(eq(agreements.id, id));
    await audit(tx, actor, { action: disputed ? "agreement.dispute" : "agreement.undispute", objectType: "agreement", objectId: id });
  });
}

// Open debt per customer, for the customer card and the portal.
export async function customerAgreements(tx: Tx, customerId: string) {
  const today = businessDate();
  const rows = await tx
    .select({ id: agreements.id, number: agreements.number, status: agreements.status, total: agreements.total, createdAt: agreements.createdAt, paid: agreementPaid, overdue: agreementOverdue(today), nextDue })
    .from(agreements)
    .where(and(eq(agreements.customerId, customerId), inArray(agreements.status, ["pending", "active", "disputed"])))
    .orderBy(desc(agreements.createdAt));
  return rows.map((r) => ({ ...r, view: viewStatus(r) }));
}
