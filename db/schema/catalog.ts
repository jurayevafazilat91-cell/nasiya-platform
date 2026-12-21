// Catalog and inventory (PRD C-1…C-6). Stock changes only through inventory_movements, which the
// app role can append to but never edit (db/migrations/0004_operations_rls.sql).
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
  uniqueIndex,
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

// Per-tenant document numbers (sale, agreement, payment, transfer, return, refund), taken in the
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
    // Serialized products are tracked unit by unit (IMEI / serial number).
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

// Sellable quantity per branch. Serialized variants: the number of in-stock units at the branch.
export const inventoryBalances = pgTable(
  "inventory_balances",
  {
    tenantId: uuid("tenant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    variantId: uuid("variant_id").notNull(),
    onHand: integer("on_hand").notNull().default(0),
    lowStock: integer("low_stock").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.branchId, t.variantId] }),
    branchFk(t),
    foreignKey({ columns: [t.tenantId, t.variantId], foreignColumns: [productVariants.tenantId, productVariants.id] }),
    check("inventory_balances_check", sql`${t.onHand} >= 0 and ${t.lowStock} >= 0`),
  ],
);

export const UNIT_STATUSES = ["in_stock", "in_transit", "sold", "written_off"] as const;

export const inventoryUnits = pgTable(
  "inventory_units",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    variantId: uuid("variant_id").notNull(),
    branchId: uuid("branch_id").notNull(),
    imei1: text("imei1"),
    imei2: text("imei2"),
    serial: text("serial"),
    status: text("status", { enum: UNIT_STATUSES }).notNull().default("in_stock"),
    unitCost: money("unit_cost").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("inventory_units_tenant_id_id_key").on(t.tenantId, t.id),
    uniqueIndex("inventory_units_imei1_key").on(t.tenantId, t.imei1).where(sql`${t.imei1} is not null`),
    uniqueIndex("inventory_units_imei2_key").on(t.tenantId, t.imei2).where(sql`${t.imei2} is not null`),
    uniqueIndex("inventory_units_serial_key").on(t.tenantId, t.serial).where(sql`${t.serial} is not null`),
    index("inventory_units_stock_idx").on(t.tenantId, t.variantId, t.branchId, t.status),
    branchFk(t),
    foreignKey({ columns: [t.tenantId, t.variantId], foreignColumns: [productVariants.tenantId, productVariants.id] }),
    check("inventory_units_status_check", sql`${t.status} in ('in_stock', 'in_transit', 'sold', 'written_off')`),
    check("inventory_units_identifier_check", sql`coalesce(${t.imei1}, ${t.serial}) is not null`),
    check("inventory_units_cost_check", sql`${t.unitCost} >= 0`),
  ],
);

export const MOVEMENT_KINDS = ["receive", "adjust", "sale", "return", "transfer_out", "transfer_in"] as const;

// Append-only ledger of every stock change; qty is signed (+ in, − out).
export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id").notNull(),
    variantId: uuid("variant_id").notNull(),
    unitId: uuid("unit_id"),
    kind: text("kind", { enum: MOVEMENT_KINDS }).notNull(),
    qty: integer("qty").notNull(),
    unitCost: money("unit_cost"),
    reason: text("reason"),
    refType: text("ref_type"),
    refId: uuid("ref_id"),
    actorId: userRef("actor_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("inventory_movements_variant_idx").on(t.tenantId, t.variantId, t.createdAt),
    branchFk(t),
    foreignKey({ columns: [t.tenantId, t.variantId], foreignColumns: [productVariants.tenantId, productVariants.id] }),
    foreignKey({ columns: [t.tenantId, t.unitId], foreignColumns: [inventoryUnits.tenantId, inventoryUnits.id] }),
    check("inventory_movements_kind_check", sql`${t.kind} in ('receive', 'adjust', 'sale', 'return', 'transfer_out', 'transfer_in')`),
    check("inventory_movements_qty_check", sql`${t.qty} <> 0`),
  ],
);

// PRD C-5: sent from one branch (stock leaves, units in transit), received at the other.
export const transfers = pgTable(
  "transfers",
  {
    tenantId: tenantRef(),
    id: uuid("id").primaryKey().defaultRandom(),
    number: bigint("number", { mode: "number" }).notNull(),
    fromBranchId: uuid("from_branch_id").notNull(),
    toBranchId: uuid("to_branch_id").notNull(),
    status: text("status", { enum: ["in_transit", "received"] }).notNull().default("in_transit"),
    note: text("note"),
    createdBy: userRef("created_by"),
    receivedBy: userRef("received_by"),
    createdAt: createdAt(),
    receivedAt: timestamp("received_at", { withTimezone: true }),
  },
  (t) => [
    unique("transfers_tenant_id_id_key").on(t.tenantId, t.id),
    unique("transfers_tenant_id_number_key").on(t.tenantId, t.number),
    foreignKey({ columns: [t.tenantId, t.fromBranchId], foreignColumns: [branches.tenantId, branches.id] }),
    foreignKey({ columns: [t.tenantId, t.toBranchId], foreignColumns: [branches.tenantId, branches.id] }),
    check("transfers_branches_check", sql`${t.fromBranchId} <> ${t.toBranchId}`),
    check("transfers_status_check", sql`${t.status} in ('in_transit', 'received')`),
  ],
);

export const transferItems = pgTable(
  "transfer_items",
  {
    tenantId: uuid("tenant_id").notNull(),
    id: uuid("id").primaryKey().defaultRandom(),
    transferId: uuid("transfer_id").notNull(),
    variantId: uuid("variant_id").notNull(),
    unitId: uuid("unit_id"),
    qty: integer("qty").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.tenantId, t.transferId], foreignColumns: [transfers.tenantId, transfers.id] }),
    foreignKey({ columns: [t.tenantId, t.variantId], foreignColumns: [productVariants.tenantId, productVariants.id] }),
    foreignKey({ columns: [t.tenantId, t.unitId], foreignColumns: [inventoryUnits.tenantId, inventoryUnits.id] }),
    check("transfer_items_qty_check", sql`${t.qty} > 0 and (${t.unitId} is null or ${t.qty} = 1)`),
  ],
);
