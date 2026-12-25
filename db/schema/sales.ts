// Customers, sales and returns (PRD D, E).
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, money, productVariants, tenantRef, userRef } from "./catalog";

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
    notes: text("notes"), // for the seller, never shown in the portal
    // Communication consent per channel (PRD D-1, I-2).
    consent: jsonb("consent").$type<{ telegram?: boolean; sms?: boolean }>().notNull().default({}),
    // The chat with the store's bot, set when the customer opens their link in Telegram (D-035).
    telegramChatId: bigint("telegram_chat_id", { mode: "number" }),
    // A merged profile is a tombstone pointing at the profile that survived (PRD D-3).
    mergedIntoId: uuid("merged_into_id"),
    // Set when the seller deletes a customer who has sales: hidden, but receipts keep their name.
    removedAt: timestamp("removed_at", { withTimezone: true }),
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

export const SALE_STATUSES = ["completed", "cancelled", "partially_returned", "returned"] as const;
export const SALE_METHODS = ["cash", "card", "transfer"] as const;

export const sales = pgTable(
  "sales",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull(),
    sellerId: userRef("seller_id").notNull(),
    customerId: uuid("customer_id"),
    type: text("type", { enum: ["cash", "installment"] }).notNull(),
    status: text("status", { enum: SALE_STATUSES }).notNull().default("completed"),
    subtotal: money("subtotal").notNull(),
    discount: money("discount").notNull(),
    total: money("total").notNull(),
    // Cash sales are paid in full at the till; installment sales are paid through the agreement.
    method: text("method", { enum: SALE_METHODS }),
    idempotencyKey: text("idempotency_key").notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("sales_tenant_id_id_key").on(t.tenantId, t.id),
    unique("sales_tenant_id_number_key").on(t.tenantId, t.number),
    unique("sales_tenant_id_idempotency_key_key").on(t.tenantId, t.idempotencyKey),
    index("sales_created_idx").on(t.tenantId, t.createdAt),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    check("sales_totals_check", sql`${t.total} = ${t.subtotal} - ${t.discount} and ${t.discount} >= 0 and ${t.total} >= 0`),
    check("sales_type_check", sql`(${t.type} = 'cash') = (${t.method} is not null) and (${t.type} = 'cash' or ${t.customerId} is not null)`),
    check("sales_status_check", sql`${t.status} in ('completed', 'cancelled', 'partially_returned', 'returned')`),
  ],
);

// A return document for whole lines of a cash sale (PRD E-6).
export const saleReturns = pgTable(
  "sale_returns",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull(),
    saleId: uuid("sale_id").notNull(),
    amount: money("amount").notNull(),
    method: text("method", { enum: SALE_METHODS }).notNull(),
    reason: text("reason").notNull(),
    actorId: userRef("actor_id"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("sale_returns_tenant_id_id_key").on(t.tenantId, t.id),
    unique("sale_returns_tenant_id_number_key").on(t.tenantId, t.number),
    foreignKey({ columns: [t.tenantId, t.saleId], foreignColumns: [sales.tenantId, sales.id] }),
    check("sale_returns_amount_check", sql`${t.amount} >= 0`),
  ],
);

export const saleItems = pgTable(
  "sale_items",
  {
    tenantId: uuid("tenant_id").notNull(),
    id: uuid("id").primaryKey().defaultRandom(),
    saleId: uuid("sale_id").notNull(),
    variantId: uuid("variant_id").notNull(),
    serial: text("serial"), // IMEI or serial number of the item sold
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
    foreignKey({ columns: [t.tenantId, t.returnId], foreignColumns: [saleReturns.tenantId, saleReturns.id] }),
    check(
      "sale_items_amounts_check",
      sql`${t.qty} > 0 and ${t.discount} >= 0 and ${t.lineTotal} = ${t.qty} * ${t.unitPrice} - ${t.discount} and ${t.lineTotal} >= 0 and (${t.serial} is null or ${t.qty} = 1)`,
    ),
  ],
);
