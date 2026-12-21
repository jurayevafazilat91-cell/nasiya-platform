// Installment agreements and the payment ledger (PRD F, G). Financial facts are append-only for the
// app role; the agreement's financial columns cannot be updated at all (column grants in
// db/migrations/0004_operations_rls.sql), so confirmed terms are never mutated (F-7).
import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { branchFk, createdAt, money, tenantRef, userRef } from "./catalog";
import { cashSessions, customers, sales } from "./sales";

export const AGREEMENT_STATUSES = ["pending", "active", "cancelled", "disputed"] as const;

// Stored status is the lifecycle only; "completed" and "overdue" are derived from the ledger.
export const agreements = pgTable(
  "installment_agreements",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull(),
    saleId: uuid("sale_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    status: text("status", { enum: AGREEMENT_STATUSES }).notNull().default("pending"),
    cashPrice: money("cash_price").notNull(),
    markup: money("markup").notNull(),
    total: money("total").notNull(),
    downPayment: money("down_payment").notNull(),
    financed: money("financed").notNull(),
    installmentsCount: integer("installments_count").notNull(),
    firstDueDate: date("first_due_date", { mode: "string" }).notNull(),
    roundingUnit: integer("rounding_unit").notNull(),
    // PQ-294 warnings at creation (F-4); acknowledging them is part of confirmation.
    warnings: jsonb("warnings").$type<string[]>().notNull().default([]),
    termsSnapshot: jsonb("terms_snapshot").notNull(),
    termsHash: text("terms_hash").notNull(),
    templateVersion: text("template_version").notNull(),
    createdBy: userRef("created_by"),
    createdAt: createdAt(),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    acknowledgedBy: userRef("acknowledged_by"),
    warningsExplained: boolean("warnings_explained").notNull().default(false),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
  },
  (t) => [
    unique("installment_agreements_tenant_id_id_key").on(t.tenantId, t.id),
    unique("installment_agreements_tenant_id_number_key").on(t.tenantId, t.number),
    unique("installment_agreements_sale_key").on(t.tenantId, t.saleId),
    index("installment_agreements_customer_idx").on(t.tenantId, t.customerId),
    branchFk(t),
    foreignKey({ columns: [t.tenantId, t.saleId], foreignColumns: [sales.tenantId, sales.id] }),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    check(
      "installment_agreements_terms_check",
      sql`${t.markup} >= 0 and ${t.total} = ${t.cashPrice} + ${t.markup} and ${t.downPayment} between 0 and ${t.total}
        and ${t.financed} = ${t.total} - ${t.downPayment} and ${t.financed} > 0
        and ${t.installmentsCount} between 1 and 60 and ${t.roundingUnit} in (1, 100, 500, 1000, 5000, 10000)`,
    ),
    check("installment_agreements_status_check", sql`${t.status} in ('pending', 'active', 'cancelled', 'disputed')`),
  ],
);

// seq 0 is the down payment (if any); seq 1…n the installments. Inserted with the agreement and
// never changed; a deferred trigger checks Σ installments = financed (FI-1).
export const scheduleItems = pgTable(
  "installment_schedule_items",
  {
    tenantId: uuid("tenant_id").notNull(),
    id: uuid("id").primaryKey().defaultRandom(),
    agreementId: uuid("agreement_id").notNull(),
    seq: integer("seq").notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    amount: money("amount").notNull(),
  },
  (t) => [
    unique("installment_schedule_items_tenant_id_id_key").on(t.tenantId, t.id),
    unique("installment_schedule_items_seq_key").on(t.tenantId, t.agreementId, t.seq),
    index("installment_schedule_items_due_idx").on(t.tenantId, t.dueDate),
    foreignKey({ columns: [t.tenantId, t.agreementId], foreignColumns: [agreements.tenantId, agreements.id] }),
    check("installment_schedule_items_check", sql`${t.amount} > 0 and ${t.seq} >= 0`),
  ],
);

export const PAYMENT_METHODS = ["cash", "card", "transfer", "credit"] as const;

// G-1: never edited or deleted; a reversal is its own row. "credit" spends the customer's credit.
export const payments = pgTable(
  "payments",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull(),
    branchId: uuid("branch_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    agreementId: uuid("agreement_id").notNull(),
    amount: money("amount").notNull(),
    method: text("method", { enum: PAYMENT_METHODS }).notNull(),
    cashierId: userRef("cashier_id").notNull(),
    cashSessionId: uuid("cash_session_id"),
    reference: text("reference"),
    note: text("note"),
    idempotencyKey: text("idempotency_key").notNull(),
    receivedAt: createdAt(),
  },
  (t) => [
    unique("payments_tenant_id_id_key").on(t.tenantId, t.id),
    unique("payments_tenant_id_number_key").on(t.tenantId, t.number),
    unique("payments_tenant_id_idempotency_key_key").on(t.tenantId, t.idempotencyKey),
    index("payments_branch_received_idx").on(t.tenantId, t.branchId, t.receivedAt),
    index("payments_agreement_idx").on(t.tenantId, t.agreementId),
    branchFk(t),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    foreignKey({ columns: [t.tenantId, t.agreementId], foreignColumns: [agreements.tenantId, agreements.id] }),
    foreignKey({ columns: [t.tenantId, t.cashSessionId], foreignColumns: [cashSessions.tenantId, cashSessions.id] }),
    check("payments_amount_check", sql`${t.amount} > 0`),
    check("payments_method_check", sql`${t.method} in ('cash', 'card', 'transfer', 'credit') and (${t.method} = 'cash') = (${t.cashSessionId} is not null)`),
  ],
);

// A deferred trigger keeps Σ allocations of a payment ≤ its amount (FI-3).
export const paymentAllocations = pgTable(
  "payment_allocations",
  {
    tenantId: uuid("tenant_id").notNull(),
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id").notNull(),
    itemId: uuid("item_id").notNull(),
    amount: money("amount").notNull(),
  },
  (t) => [
    index("payment_allocations_item_idx").on(t.tenantId, t.itemId),
    index("payment_allocations_payment_idx").on(t.tenantId, t.paymentId),
    foreignKey({ columns: [t.tenantId, t.paymentId], foreignColumns: [payments.tenantId, payments.id] }),
    foreignKey({ columns: [t.tenantId, t.itemId], foreignColumns: [scheduleItems.tenantId, scheduleItems.id] }),
    check("payment_allocations_amount_check", sql`${t.amount} > 0`),
  ],
);

// G-5: a reversed payment and its allocations stop counting; nothing is deleted.
export const paymentReversals = pgTable(
  "payment_reversals",
  {
    tenantId: uuid("tenant_id").notNull(),
    paymentId: uuid("payment_id").notNull(),
    reason: text("reason").notNull(),
    actorId: userRef("actor_id"),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.paymentId] }),
    foreignKey({ columns: [t.tenantId, t.paymentId], foreignColumns: [payments.tenantId, payments.id] }),
  ],
);

export const CREDIT_KINDS = ["overpayment", "spent", "refund", "reversal"] as const;

// Customer credit (FI-6): balance = Σ amount, kept ≥ 0 by a deferred trigger.
export const creditEntries = pgTable(
  "customer_credit_entries",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id").notNull(),
    amount: money("amount").notNull(),
    kind: text("kind", { enum: CREDIT_KINDS }).notNull(),
    refType: text("ref_type").notNull(),
    refId: uuid("ref_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("customer_credit_entries_customer_idx").on(t.tenantId, t.customerId),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    check("customer_credit_entries_check", sql`${t.amount} <> 0 and ${t.kind} in ('overpayment', 'spent', 'refund', 'reversal')`),
  ],
);

// G-4: paying customer credit back out.
export const refunds = pgTable(
  "refunds",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull(),
    branchId: uuid("branch_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    amount: money("amount").notNull(),
    method: text("method", { enum: ["cash", "card", "transfer"] }).notNull(),
    cashSessionId: uuid("cash_session_id"),
    reason: text("reason").notNull(),
    actorId: userRef("actor_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("refunds_tenant_id_number_key").on(t.tenantId, t.number),
    unique("refunds_tenant_id_idempotency_key_key").on(t.tenantId, t.idempotencyKey),
    branchFk(t),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    foreignKey({ columns: [t.tenantId, t.cashSessionId], foreignColumns: [cashSessions.tenantId, cashSessions.id] }),
    check("refunds_check", sql`${t.amount} > 0 and (${t.method} = 'cash') = (${t.cashSessionId} is not null)`),
  ],
);

// G-9: card and transfer payments ticked off against the bank statement by hand.
export const reconciliationMarks = pgTable(
  "reconciliation_marks",
  {
    tenantId: uuid("tenant_id").notNull(),
    paymentId: uuid("payment_id").notNull(),
    statementRef: text("statement_ref"),
    markedBy: userRef("marked_by"),
    markedAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.paymentId] }),
    foreignKey({ columns: [t.tenantId, t.paymentId], foreignColumns: [payments.tenantId, payments.id] }),
  ],
);
