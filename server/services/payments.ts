import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { agreements, creditEntries, customers, paymentAllocations, paymentReversals, payments, reconciliationMarks, refunds, scheduleItems } from "@/db/schema";
import { dayRange } from "@/lib/dates";
import { allocate } from "@/lib/installments";
import type { Tx } from "@/server/db";
import { itemPaid, scheduleOf } from "@/server/services/agreements";
import { audit, inTenant, LIST_LIMIT, lockKey, nextNumber, outer, requireId, ServiceError } from "@/server/services/context";
import { creditBalance } from "@/server/services/customers";
import { tellPayment } from "@/server/services/telegram";
import type { Membership } from "@/server/services/tenancy";

// Payments against agreements (PRD F, USER_FLOWS 7–8). A payment is allocated oldest item first;
// what is left becomes customer credit. Nothing is edited or deleted: a mistake is reversed.

export type PaymentMethod = "cash" | "card" | "transfer" | "credit";

const validKey = (key: string) => {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) throw new ServiceError("badRequest");
};

// Credit moves for one customer are serialised, so the balance checked is the balance written.
const lockCredit = (tx: Tx, actor: Membership, customerId: string) => lockKey(tx, actor.tenant.id, "credit", customerId);

// Inside the caller's transaction, with the agreement row already locked (FOR UPDATE).
export async function insertPayment(
  tx: Tx,
  actor: Membership,
  p: { agreementId: string; customerId: string; amount: bigint; method: PaymentMethod; reference?: string | null; note?: string | null; idempotencyKey: string },
) {
  if (p.amount <= 0n) throw new ServiceError("amountInvalid");
  const items = await tx
    .select({ id: scheduleItems.id, amount: scheduleItems.amount, paid: itemPaid })
    .from(scheduleItems)
    .where(eq(scheduleItems.agreementId, p.agreementId))
    .orderBy(asc(scheduleItems.seq));
  const { allocations, leftover } = allocate(items, p.amount);
  await lockCredit(tx, actor, p.customerId);
  if (p.method === "credit") {
    if (leftover > 0n) throw new ServiceError("creditOverpay");
    if ((await creditBalance(tx, p.customerId)) < p.amount) throw new ServiceError("creditInsufficient");
  }
  const number = await nextNumber(tx, actor.tenant.id, "payment");
  const [payment] = await tx
    .insert(payments)
    .values({
      tenantId: actor.tenant.id,
      number,
      customerId: p.customerId,
      agreementId: p.agreementId,
      amount: p.amount,
      method: p.method,
      cashierId: actor.userId,
      reference: p.reference || null,
      note: p.note || null,
      idempotencyKey: p.idempotencyKey,
    })
    .returning({ id: payments.id });
  if (allocations.length) {
    await tx.insert(paymentAllocations).values(allocations.map((a) => ({ tenantId: actor.tenant.id, paymentId: payment.id, itemId: a.itemId, amount: a.amount })));
  }
  const credit = { tenantId: actor.tenant.id, customerId: p.customerId, refType: "payment", refId: payment.id };
  if (leftover > 0n) await tx.insert(creditEntries).values({ ...credit, amount: leftover, kind: "overpayment" });
  if (p.method === "credit") await tx.insert(creditEntries).values({ ...credit, amount: -p.amount, kind: "spent" });
  return { id: payment.id, number, leftover };
}

export async function recordPayment(
  actor: Membership,
  input: { agreementId: string; amount: bigint; method: PaymentMethod; reference?: string | null; note?: string | null; idempotencyKey: string },
) {
  requireId(input.agreementId);
  validKey(input.idempotencyKey);
  const done = await inTenant(actor, async (tx) => {
    // FI-8: a double-submitted form waits here, then finds the first payment.
    await lockKey(tx, actor.tenant.id, "payment", input.idempotencyKey);
    const [before] = await tx.select().from(payments).where(eq(payments.idempotencyKey, input.idempotencyKey));
    if (before) {
      if (before.agreementId !== input.agreementId || before.amount !== input.amount || before.method !== input.method) throw new ServiceError("keyReused");
      return { id: before.id, replay: true };
    }
    const [a] = await tx.select().from(agreements).where(eq(agreements.id, input.agreementId)).for("update");
    if (!a) throw new ServiceError("notFound");
    if (a.status !== "active" && a.status !== "disputed") throw new ServiceError("agreementNotActive");
    const result = await insertPayment(tx, actor, { ...input, customerId: a.customerId });
    await audit(tx, actor, {
      action: "payment.record",
      objectType: "payment",
      objectId: result.id,
      diff: { agreement: a.number, amount: input.amount.toString(), method: input.method, toCredit: result.leftover.toString() },
    });
    return { id: result.id, replay: false };
  });
  if (!done.replay) await tellPayment(actor, done.id);
  return done;
}

// USER_FLOWS 8: a reversal row plus compensating entries; the payment itself stays as it was.
export async function reversePayment(actor: Membership, paymentId: string, reason: string) {
  requireId(paymentId);
  await inTenant(actor, async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) throw new ServiceError("notFound");
    const [reversed] = await tx.select({ id: paymentReversals.paymentId }).from(paymentReversals).where(eq(paymentReversals.paymentId, paymentId));
    if (reversed) throw new ServiceError("alreadyReversed");
    // The lock makes a deletion of the customer that runs now wait and see the debt, or be seen here.
    const [c] = await tx.select({ removedAt: customers.removedAt }).from(customers).where(eq(customers.id, p.customerId)).for("no key update");
    await lockCredit(tx, actor, p.customerId);
    const [{ toCredit }] = await tx
      .select({ toCredit: sql<string>`coalesce(sum(${creditEntries.amount}), 0)` })
      .from(creditEntries)
      .where(and(eq(creditEntries.refType, "payment"), eq(creditEntries.refId, paymentId), eq(creditEntries.kind, "overpayment")));
    const overpaid = BigInt(toCredit);
    // The overpayment this payment put on credit must still be there to take back (FI-6).
    if (overpaid > 0n && (await creditBalance(tx, p.customerId)) < overpaid) throw new ServiceError("creditSpent");
    await tx.insert(paymentReversals).values({ tenantId: actor.tenant.id, paymentId, reason, actorId: actor.userId });
    const credit = { tenantId: actor.tenant.id, customerId: p.customerId, kind: "reversal" as const, refType: "payment_reversal", refId: paymentId };
    if (overpaid > 0n) await tx.insert(creditEntries).values({ ...credit, amount: -overpaid });
    if (p.method === "credit") await tx.insert(creditEntries).values({ ...credit, amount: p.amount });
    // The debt is open again, so a deleted customer returns to the list.
    if (c.removedAt) await tx.update(customers).set({ removedAt: null }).where(eq(customers.id, p.customerId));
    await audit(tx, actor, { action: "payment.reverse", objectType: "payment", objectId: paymentId, diff: { amount: p.amount.toString(), reason, ...(c.removedAt && { customerRestored: true }) } });
  });
  await tellPayment(actor, paymentId);
}

// PRD F-5: customer credit paid back in money; once per idempotency key (FI-8), like payments.
export async function refundCredit(
  actor: Membership,
  input: { customerId: string; amount: bigint; method: "cash" | "card" | "transfer"; reason: string; idempotencyKey: string },
) {
  requireId(input.customerId);
  validKey(input.idempotencyKey);
  if (input.amount <= 0n) throw new ServiceError("amountInvalid");
  return inTenant(actor, async (tx) => {
    await lockKey(tx, actor.tenant.id, "refund", input.idempotencyKey);
    const [done] = await tx.select().from(refunds).where(eq(refunds.idempotencyKey, input.idempotencyKey));
    if (done) {
      if (done.customerId !== input.customerId || done.amount !== input.amount || done.method !== input.method) throw new ServiceError("keyReused");
      return { id: done.id, number: done.number, replay: true };
    }
    // The lock makes a merge that runs now finish first: its credit is then the other profile's.
    const [c] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, input.customerId)).for("share");
    if (!c) throw new ServiceError("notFound");
    await lockCredit(tx, actor, input.customerId);
    if ((await creditBalance(tx, input.customerId)) < input.amount) throw new ServiceError("creditInsufficient");
    const number = await nextNumber(tx, actor.tenant.id, "refund");
    const [r] = await tx
      .insert(refunds)
      .values({ tenantId: actor.tenant.id, number, customerId: input.customerId, amount: input.amount, method: input.method, reason: input.reason, actorId: actor.userId, idempotencyKey: input.idempotencyKey })
      .returning({ id: refunds.id });
    await tx.insert(creditEntries).values({ tenantId: actor.tenant.id, customerId: input.customerId, amount: -input.amount, kind: "refund", refType: "refund", refId: r.id });
    await audit(tx, actor, { action: "credit.refund", objectType: "refund", objectId: r.id, diff: { amount: input.amount.toString(), method: input.method } });
    return { id: r.id, number, replay: false };
  });
}

const reversedSql = sql<boolean>`exists (select 1 from payment_reversals r where r.payment_id = ${outer(payments.id)})`;
const reconciledSql = sql<boolean>`exists (select 1 from reconciliation_marks m where m.payment_id = ${outer(payments.id)})`;
// Money that must show up on a bank statement and has not been ticked off yet.
const unreconciledSql = sql<boolean>`(not ${reconciledSql} and not ${reversedSql} and ${payments.method} in ('card', 'transfer'))`;

export async function listPayments(actor: Membership, filter: { from: string; to: string; method?: PaymentMethod; unreconciled?: boolean; limit?: number }) {
  const { start, end } = dayRange(filter.from, filter.to);
  return inTenant(actor, (tx) =>
    tx
      .select({
        id: payments.id,
        number: payments.number,
        amount: payments.amount,
        method: payments.method,
        reference: payments.reference,
        receivedAt: payments.receivedAt,
        customerId: payments.customerId,
        customerName: customers.fullName,
        agreementId: payments.agreementId,
        agreementNumber: agreements.number,
        reversed: reversedSql,
        reconciled: reconciledSql,
      })
      .from(payments)
      .innerJoin(customers, eq(customers.id, payments.customerId))
      .innerJoin(agreements, eq(agreements.id, payments.agreementId))
      .where(
        and(
          gte(payments.receivedAt, start),
          lt(payments.receivedAt, end),
          filter.method ? eq(payments.method, filter.method) : undefined,
          filter.unreconciled ? unreconciledSql : undefined,
        ),
      )
      .orderBy(desc(payments.receivedAt))
      .limit(filter.limit ?? LIST_LIMIT),
  );
}

// The receipt (USER_FLOWS 7): what was paid, where it went and what is left.
export async function getPayment(actor: Membership, id: string) {
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [p] = await tx
      .select({ payment: payments, customerName: customers.fullName, agreementNumber: agreements.number, agreementTotal: agreements.total, reversed: reversedSql, reconciled: reconciledSql })
      .from(payments)
      .innerJoin(customers, eq(customers.id, payments.customerId))
      .innerJoin(agreements, eq(agreements.id, payments.agreementId))
      .where(eq(payments.id, id));
    if (!p) throw new ServiceError("notFound");
    const allocations = await tx
      .select({ seq: scheduleItems.seq, dueDate: scheduleItems.dueDate, amount: paymentAllocations.amount })
      .from(paymentAllocations)
      .innerJoin(scheduleItems, eq(scheduleItems.id, paymentAllocations.itemId))
      .where(eq(paymentAllocations.paymentId, id))
      .orderBy(asc(scheduleItems.seq));
    const [reversal] = await tx.select().from(paymentReversals).where(eq(paymentReversals.paymentId, id));
    const [{ toCredit }] = await tx
      .select({ toCredit: sql<string>`coalesce(sum(${creditEntries.amount}), 0)` })
      .from(creditEntries)
      .where(and(eq(creditEntries.refType, "payment"), eq(creditEntries.refId, id), eq(creditEntries.kind, "overpayment")));
    const schedule = await scheduleOf(tx, p.payment.agreementId);
    const remaining = schedule.reduce((s, i) => s + i.amount - i.paid, 0n);
    return { ...p, allocations, reversal: reversal ?? null, toCredit: BigInt(toCredit), remaining };
  });
}

// Card and transfer payments ticked off against the bank statement (PRD F-7).
export async function setReconciled(actor: Membership, paymentIds: string[], statementRef: string | null, reconciled: boolean) {
  paymentIds.forEach(requireId);
  if (!paymentIds.length) return;
  return inTenant(actor, async (tx) => {
    const rows = await tx.select({ id: payments.id }).from(payments).where(inArray(payments.id, paymentIds));
    if (rows.length !== paymentIds.length) throw new ServiceError("notFound");
    if (reconciled) {
      await tx
        .insert(reconciliationMarks)
        .values(paymentIds.map((paymentId) => ({ tenantId: actor.tenant.id, paymentId, statementRef, markedBy: actor.userId })))
        .onConflictDoNothing();
    } else {
      await tx.delete(reconciliationMarks).where(inArray(reconciliationMarks.paymentId, paymentIds));
    }
    await audit(tx, actor, { action: reconciled ? "payment.reconcile" : "payment.unreconcile", objectType: "payment", objectId: paymentIds[0], diff: { count: paymentIds.length, statementRef } });
  });
}
