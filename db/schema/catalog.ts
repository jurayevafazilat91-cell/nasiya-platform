// Catalog (PRD C-1, C-2).
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { branches, tenants } from "./tenancy";

export const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
export const tenantRef = () =>
  uuid("tenant_id")
    .notNull()
    .references(() => tenants.id);
// Whole soʻm (DECISIONS D-009).
export const money = (name: string) => bigint(name, { mode: "bigint" });
export const userRef = (name: string) => text(name).references(() => user.id);
type Col = Parameters<typeof foreignKey>[0]["columns"][number];
export const branchFk = (t: { tenantId: Col; branchId: Col }) =>
  foreignKey({ columns: [t.tenantId, t.branchId], foreignColumns: [branches.tenantId, branches.id] });

// Per-tenant document numbers (sale, agreement, payment, return, refund), taken in the
// same transaction as the document, so numbers have no gaps from rolled-back work.
export const counters = pgTable(
  "counters",
  {
    tenantId: tenantRef(),
    kind: text("kind").notNull(),
    value: bigint("value", { mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.kind] })],
);

export const products = pgTable(
  "products",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    brand: text("brand"),
    category: text("category"),
    // Sold one by one with an IMEI or serial number, which the seller enters at the till.
    isSerialized: boolean("is_serialized").notNull().default(false),
    warrantyMonths: integer("warranty_months"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique("products_tenant_id_id_key").on(t.tenantId, t.id),
    index("products_tenant_id_name_idx").on(t.tenantId, t.name),
    check("products_warranty_check", sql`${t.warrantyMonths} is null or ${t.warrantyMonths} between 0 and 120`),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id").notNull(),
    // Colour, storage… shown after the product name; empty for a product with one variant.
    name: text("name").notNull().default(""),
    sku: text("sku").notNull(),
    barcode: text("barcode"),
    price: money("price").notNull(),
    cost: money("cost").notNull().default(sql`0`), // a bigint default breaks drizzle-kit's JSON snapshot
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique("product_variants_tenant_id_id_key").on(t.tenantId, t.id),
    unique("product_variants_tenant_id_sku_key").on(t.tenantId, t.sku),
    index("product_variants_barcode_idx").on(t.tenantId, t.barcode),
    foreignKey({ columns: [t.tenantId, t.productId], foreignColumns: [products.tenantId, products.id] }),
    check("product_variants_price_check", sql`${t.price} >= 0 and ${t.cost} >= 0`),
  ],
);
