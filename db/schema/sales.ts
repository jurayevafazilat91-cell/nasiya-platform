// Customers, sales, returns and cash sessions (PRD D, E, G-8).
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { branchFk, createdAt, inventoryUnits, money, productVariants, tenantRef, userRef } from "./catalog";

// Minimum necessary data only (PRD D-4): no passport, ID number or biometrics.
export const customers = pgTable(
  "customers",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(), // 998XXXXXXXXX
    phone2: text("phone2"),
    address: text("address"),
    notes: text("notes"), // staff only, never shown in the portal
    // Communication consent per channel (PRD D-1, I-2).
    consent: jsonb("consent").$type<{ telegram?: boolean; sms?: boolean }>().notNull().default({}),
    // A merged profile is a tombstone pointing at the profile that survived (PRD D-3).
    mergedIntoId: uuid("merged_into_id"),
    createdBy: userRef("created_by"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("customers_tenant_id_id_key").on(t.tenantId, t.id),
    index("customers_phone_idx").on(t.tenantId, t.phone),
    foreignKey({ columns: [t.tenantId, t.mergedIntoId], foreignColumns: [t.tenantId, t.id] }),
    check("customers_phone_check", sql`${t.phone} ~ '^998[0-9]{9}$' and (${t.phone2} is null or ${t.phone2} ~ '^998[0-9]{9}$')`),
  ],
);

// G-8: one open session per cashier per branch; expected vs counted is stored at close.
export const cashSessions = pgTable(
  "cash_sessions",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id").notNull(),
    cashierId: userRef("cashier_id").notNull(),
    openedAt: createdAt(),
    openingFloat: money("opening_float").notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    expectedAmount: money("expected_amount"),
    countedAmount: money("counted_amount"),
    note: text("note"),
  },
  (t) => [
    unique("cash_sessions_tenant_id_id_key").on(t.tenantId, t.id),
    uniqueIndex("cash_sessions_one_open_key").on(t.tenantId, t.branchId, t.cashierId).where(sql`${t.closedAt} is null`),
    branchFk(t),
    check("cash_sessions_amounts_check", sql`${t.openingFloat} >= 0 and (${t.closedAt} is null) = (${t.countedAmount} is null)`),
  ],
);

export const CASH_KINDS = ["sale", "payment", "return", "refund", "payout", "deposit"] as const;

// Append-only. Signed amounts; expected cash at close = opening float + Σ amount.
export const cashMovements = pgTable(
  "cash_movements",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id").notNull(),
    kind: text("kind", { enum: CASH_KINDS }).notNull(),
    amount: money("amount").notNull(),
    refType: text("ref_type"),
    refId: uuid("ref_id"),
    note: text("note"),
    actorId: userRef("actor_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("cash_movements_session_idx").on(t.tenantId, t.sessionId),
    foreignKey({ columns: [t.tenantId, t.sessionId], foreignColumns: [cashSessions.tenantId, cashSessions.id] }),
    check("cash_movements_kind_check", sql`${t.kind} in ('sale', 'payment', 'return', 'refund', 'payout', 'deposit') and ${t.amount} <> 0`),
  ],
);

export const SALE_STATUSES = ["completed", "cancelled", "partially_returned", "returned"] as const;
export const SALE_METHODS = ["cash", "card", "transfer"] as const;

export const sales = pgTable(
  "sales",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull(),
    branchId: uuid("branch_id").notNull(),
    sellerId: userRef("seller_id").notNull(),
    customerId: uuid("customer_id"),
    type: text("type", { enum: ["cash", "installment"] }).notNull(),
    status: text("status", { enum: SALE_STATUSES }).notNull().default("completed"),
    subtotal: money("subtotal").notNull(),
    discount: money("discount").notNull(),
    total: money("total").notNull(),
    // Cash sales are paid in full at the till; installment sales are paid through the agreement.
    method: text("method", { enum: SALE_METHODS }),
    cashSessionId: uuid("cash_session_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("sales_tenant_id_id_key").on(t.tenantId, t.id),
    unique("sales_tenant_id_number_key").on(t.tenantId, t.number),
    unique("sales_tenant_id_idempotency_key_key").on(t.tenantId, t.idempotencyKey),
    index("sales_branch_created_idx").on(t.tenantId, t.branchId, t.createdAt),
    branchFk(t),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    foreignKey({ columns: [t.tenantId, t.cashSessionId], foreignColumns: [cashSessions.tenantId, cashSessions.id] }),
    check("sales_totals_check", sql`${t.total} = ${t.subtotal} - ${t.discount} and ${t.discount} >= 0 and ${t.total} >= 0`),
    check("sales_type_check", sql`(${t.type} = 'cash') = (${t.method} is not null) and (${t.type} = 'cash' or ${t.customerId} is not null)`),
    check("sales_cash_session_check", sql`(${t.method} = 'cash') = (${t.cashSessionId} is not null)`),
    check("sales_status_check", sql`${t.status} in ('completed', 'cancelled', 'partially_returned', 'returned')`),
  ],
);

// A return document for whole lines of a cash sale (PRD E-6); refunds leave the cash session.
export const saleReturns = pgTable(
  "sale_returns",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull(),
    saleId: uuid("sale_id").notNull(),
    amount: money("amount").notNull(),
    method: text("method", { enum: SALE_METHODS }).notNull(),
    cashSessionId: uuid("cash_session_id"),
    reason: text("reason").notNull(),
    actorId: userRef("actor_id"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("sale_returns_tenant_id_id_key").on(t.tenantId, t.id),
    unique("sale_returns_tenant_id_number_key").on(t.tenantId, t.number),
    foreignKey({ columns: [t.tenantId, t.saleId], foreignColumns: [sales.tenantId, sales.id] }),
    foreignKey({ columns: [t.tenantId, t.cashSessionId], foreignColumns: [cashSessions.tenantId, cashSessions.id] }),
    check("sale_returns_amount_check", sql`${t.amount} >= 0 and (${t.method} = 'cash') = (${t.cashSessionId} is not null)`),
  ],
);

export const saleItems = pgTable(
  "sale_items",
  {
    tenantId: uuid("tenant_id").notNull(),
    id: uuid("id").primaryKey().defaultRandom(),
    saleId: uuid("sale_id").notNull(),
    variantId: uuid("variant_id").notNull(),
    unitId: uuid("unit_id"),
    qty: integer("qty").notNull(),
    unitPrice: money("unit_price").notNull(),
    discount: money("discount").notNull(),
    lineTotal: money("line_total").notNull(),
    unitCost: money("unit_cost").notNull(), // cost at the time of sale, for margin reports
    returnId: uuid("return_id"), // set once when the whole line is returned
  },
  (t) => [
    unique("sale_items_tenant_id_id_key").on(t.tenantId, t.id),
    index("sale_items_sale_idx").on(t.tenantId, t.saleId),
    foreignKey({ columns: [t.tenantId, t.saleId], foreignColumns: [sales.tenantId, sales.id] }),
    foreignKey({ columns: [t.tenantId, t.variantId], foreignColumns: [productVariants.tenantId, productVariants.id] }),
    foreignKey({ columns: [t.tenantId, t.unitId], foreignColumns: [inventoryUnits.tenantId, inventoryUnits.id] }),
    foreignKey({ columns: [t.tenantId, t.returnId], foreignColumns: [saleReturns.tenantId, saleReturns.id] }),
    check(
      "sale_items_amounts_check",
      sql`${t.qty} > 0 and ${t.discount} >= 0 and ${t.lineTotal} = ${t.qty} * ${t.unitPrice} - ${t.discount} and ${t.lineTotal} >= 0 and (${t.unitId} is null or ${t.qty} = 1)`,
    ),
  ],
);
