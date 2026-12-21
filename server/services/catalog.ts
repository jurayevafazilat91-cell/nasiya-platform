import { and, asc, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { branches, inventoryBalances, inventoryMovements, inventoryUnits, productVariants, products, transferItems, transfers } from "@/db/schema";
import { isValidImei } from "@/lib/imei";
import type { Permission } from "@/server/authz/permissions";
import type { Tx } from "@/server/db";
import { audit, ensure, ensureBranchAccess, inScope, inTenant, lockKey, mapPgError, nextNumber, outer, requireId, ServiceError, usableBranch } from "@/server/services/context";
import { ensureWithinLimit } from "@/server/services/settings";
import type { Membership } from "@/server/services/tenancy";

// Catalog and stock (PRD C-1…C-6). Every quantity change is an inventory_movements row; the
// database applies it to the branch balance and refuses one that would go below zero.

const READERS: Permission[] = ["product.manage", "inventory.receive", "inventory.adjust", "inventory.transfer", "sale.create"];
const UNIQUE = {
  product_variants_tenant_id_sku_key: "skuTaken",
  inventory_units_imei1_key: "imeiTaken",
  inventory_units_imei2_key: "imeiTaken",
  inventory_units_serial_key: "serialTaken",
  inventory_balances_check: "insufficientStock",
};
const fail = (e: unknown) => mapPgError(e, UNIQUE);

// ILIKE pattern for user text, with its wildcards escaped.
export const contains = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export type ProductInput = { name: string; brand: string | null; category: string | null; isSerialized: boolean; warrantyMonths: number | null };
export type VariantInput = { name: string; sku: string; barcode: string | null; price: bigint; cost: bigint };

const hideCost = <T extends { cost: bigint | null }>(actor: Membership, rows: T[]) =>
  actor.permissions.has("cost.view") ? rows : rows.map((r) => ({ ...r, cost: null }));

export async function listProducts(actor: Membership, filter: { q?: string } = {}) {
  ensure(actor, ...READERS);
  return inTenant(actor, async (tx) => {
    const q = filter.q?.trim();
    const match = q
      ? or(
          ilike(products.name, contains(q)),
          ilike(products.brand, contains(q)),
          sql`exists (select 1 from product_variants v where v.product_id = ${outer(products.id)} and (v.sku ilike ${contains(q)} or v.barcode = ${q}))`,
        )
      : undefined;
    const list = await tx.select().from(products).where(match).orderBy(desc(products.isActive), asc(products.name)).limit(300);
    if (list.length === 0) return [];
    const variants = await tx.select().from(productVariants).where(inArray(productVariants.productId, list.map((p) => p.id))).orderBy(asc(productVariants.createdAt));
    const stock = await tx
      .select({ variantId: inventoryBalances.variantId, onHand: sql<number>`sum(${inventoryBalances.onHand})::int` })
      .from(inventoryBalances)
      .where(and(inArray(inventoryBalances.variantId, variants.map((v) => v.id)), inScope(actor, inventoryBalances.branchId)))
      .groupBy(inventoryBalances.variantId);
    return list.map((p) => {
      const own = hideCost(actor, variants.filter((v) => v.productId === p.id)).map((v) => ({ ...v, onHand: stock.find((s) => s.variantId === v.id)?.onHand ?? 0 }));
      return { ...p, variants: own, onHand: own.reduce((n, v) => n + v.onHand, 0) };
    });
  });
}

export async function getProduct(actor: Membership, id: string) {
  ensure(actor, ...READERS);
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [product] = await tx.select().from(products).where(eq(products.id, id));
    if (!product) throw new ServiceError("notFound");
    const variants = hideCost(actor, await tx.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(asc(productVariants.createdAt)));
    const ids = variants.map((v) => v.id);
    const balances = await tx
      .select({ branchId: inventoryBalances.branchId, branchName: branches.name, variantId: inventoryBalances.variantId, onHand: inventoryBalances.onHand, lowStock: inventoryBalances.lowStock })
      .from(inventoryBalances)
      .innerJoin(branches, eq(branches.id, inventoryBalances.branchId))
      .where(and(inArray(inventoryBalances.variantId, ids), inScope(actor, inventoryBalances.branchId)))
      .orderBy(asc(branches.name));
    const units = product.isSerialized
      ? await tx
          .select({ id: inventoryUnits.id, variantId: inventoryUnits.variantId, branchId: inventoryUnits.branchId, imei1: inventoryUnits.imei1, imei2: inventoryUnits.imei2, serial: inventoryUnits.serial, status: inventoryUnits.status, createdAt: inventoryUnits.createdAt })
          .from(inventoryUnits)
          .where(and(inArray(inventoryUnits.variantId, ids), inScope(actor, inventoryUnits.branchId), ne(inventoryUnits.status, "sold")))
          .orderBy(desc(inventoryUnits.createdAt))
          .limit(200)
      : [];
    const movements = await tx
      .select({ id: inventoryMovements.id, kind: inventoryMovements.kind, qty: inventoryMovements.qty, reason: inventoryMovements.reason, variantId: inventoryMovements.variantId, branchName: branches.name, createdAt: inventoryMovements.createdAt })
      .from(inventoryMovements)
      .innerJoin(branches, eq(branches.id, inventoryMovements.branchId))
      .where(and(inArray(inventoryMovements.variantId, ids), inScope(actor, inventoryMovements.branchId)))
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(30);
    return { product, variants, balances, units, movements };
  });
}

export async function createProduct(actor: Membership, product: ProductInput, variant: VariantInput) {
  ensure(actor, "product.manage");
  return inTenant(actor, async (tx) => {
    await ensureWithinLimit(tx, "products");
    const [p] = await tx.insert(products).values({ tenantId: actor.tenant.id, ...product }).returning({ id: products.id });
    await tx.insert(productVariants).values({ tenantId: actor.tenant.id, productId: p.id, ...variant });
    await audit(tx, actor, { action: "product.create", objectType: "product", objectId: p.id, diff: { name: product.name, sku: variant.sku, price: variant.price.toString() } });
    return p;
  }).catch(fail);
}

export async function updateProduct(actor: Membership, id: string, input: ProductInput & { isActive: boolean }) {
  ensure(actor, "product.manage");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [before] = await tx.select().from(products).where(eq(products.id, id)).for("update");
    if (!before) throw new ServiceError("notFound");
    if (before.isSerialized !== input.isSerialized) {
      const [moved] = await tx.select({ id: inventoryMovements.id }).from(inventoryMovements).innerJoin(productVariants, eq(productVariants.id, inventoryMovements.variantId)).where(eq(productVariants.productId, id)).limit(1);
      if (moved) throw new ServiceError("serializedLocked");
    }
    if (!before.isActive && input.isActive) await ensureWithinLimit(tx, "products");
    await tx.update(products).set(input).where(eq(products.id, id));
    await audit(tx, actor, { action: "product.update", objectType: "product", objectId: id, diff: { name: input.name, isActive: input.isActive } });
  });
}

export async function addVariant(actor: Membership, productId: string, variant: VariantInput) {
  ensure(actor, "product.manage");
  requireId(productId);
  return inTenant(actor, async (tx) => {
    const [p] = await tx.select({ id: products.id }).from(products).where(eq(products.id, productId));
    if (!p) throw new ServiceError("notFound");
    const [v] = await tx.insert(productVariants).values({ tenantId: actor.tenant.id, productId, ...variant }).returning({ id: productVariants.id });
    await audit(tx, actor, { action: "variant.create", objectType: "variant", objectId: v.id, diff: { sku: variant.sku, price: variant.price.toString() } });
    return v;
  }).catch(fail);
}

// Price changes apply to future sales only; past sale lines keep their own price.
export async function updateVariant(actor: Membership, id: string, input: VariantInput & { isActive: boolean }) {
  ensure(actor, "product.manage");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [before] = await tx.select().from(productVariants).where(eq(productVariants.id, id));
    if (!before) throw new ServiceError("notFound");
    // Without cost.view the cost field is not shown, so it must not be overwritten either.
    const cost = actor.permissions.has("cost.view") ? input.cost : before.cost;
    await tx.update(productVariants).set({ ...input, cost }).where(eq(productVariants.id, id));
    await audit(tx, actor, {
      action: "variant.update",
      objectType: "variant",
      objectId: id,
      diff: { sku: input.sku, price: { from: before.price.toString(), to: input.price.toString() }, isActive: input.isActive },
    });
  }).catch(fail);
}

export async function setLowStock(actor: Membership, branchId: string, variantId: string, lowStock: number) {
  ensure(actor, "product.manage", "inventory.adjust");
  requireId(variantId);
  return inTenant(actor, async (tx) => {
    await usableBranch(tx, actor, branchId);
    await variantFor(tx, variantId);
    await tx
      .insert(inventoryBalances)
      .values({ tenantId: actor.tenant.id, branchId, variantId, lowStock })
      .onConflictDoUpdate({ target: [inventoryBalances.tenantId, inventoryBalances.branchId, inventoryBalances.variantId], set: { lowStock } });
  });
}

async function variantFor(tx: Tx, variantId: string) {
  requireId(variantId);
  const [v] = await tx
    .select({ id: productVariants.id, cost: productVariants.cost, price: productVariants.price, isSerialized: products.isSerialized, active: sql<boolean>`${productVariants.isActive} and ${products.isActive}` })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(productVariants.id, variantId));
  if (!v) throw new ServiceError("notFound");
  return v;
}

export type UnitInput = { imei1: string | null; imei2: string | null; serial: string | null };

// USER_FLOWS 3. Serialized products: one unit per IMEI/serial, each checked (Luhn, unique in the
// store); the line is refused as a whole if any unit is wrong.
export async function receiveStock(
  actor: Membership,
  input: { branchId: string; variantId: string; qty: number; unitCost: bigint | null; units: UnitInput[]; note: string | null },
) {
  ensure(actor, "inventory.receive");
  return inTenant(actor, async (tx) => {
    await usableBranch(tx, actor, input.branchId);
    const v = await variantFor(tx, input.variantId);
    if (!v.active) throw new ServiceError("inactiveProduct");
    const unitCost = input.unitCost ?? v.cost;
    const base = { tenantId: actor.tenant.id, branchId: input.branchId, variantId: v.id, kind: "receive" as const, unitCost, reason: input.note, actorId: actor.userId };
    let qty = input.qty;
    if (v.isSerialized) {
      if (input.units.length === 0) throw new ServiceError("unitsRequired");
      const codes = input.units.flatMap((u) => [u.imei1, u.imei2, u.serial]).filter((c): c is string => !!c);
      if (new Set(codes).size !== codes.length) throw new ServiceError("imeiTaken");
      for (const u of input.units) {
        if (!u.imei1 && !u.serial) throw new ServiceError("unitIdRequired");
        if ((u.imei1 && !isValidImei(u.imei1)) || (u.imei2 && !isValidImei(u.imei2))) throw new ServiceError("imeiInvalid");
      }
      // The unique indexes are per column; a code must also not be another unit's IMEI 2 or serial.
      // The lock makes two receives with crossed codes run one after the other.
      await lockKey(tx, actor.tenant.id, "unit-codes");
      const [taken] = await tx
        .select({ id: inventoryUnits.id })
        .from(inventoryUnits)
        .where(or(inArray(inventoryUnits.imei1, codes), inArray(inventoryUnits.imei2, codes), inArray(inventoryUnits.serial, codes)))
        .limit(1);
      if (taken) throw new ServiceError("imeiTaken");
      const created = await tx
        .insert(inventoryUnits)
        .values(input.units.map((u) => ({ tenantId: actor.tenant.id, variantId: v.id, branchId: input.branchId, unitCost, ...u })))
        .returning({ id: inventoryUnits.id });
      await tx.insert(inventoryMovements).values(created.map((u) => ({ ...base, unitId: u.id, qty: 1 })));
      qty = created.length;
    } else {
      if (input.units.length) throw new ServiceError("notSerialized");
      if (!(qty > 0)) throw new ServiceError("qtyInvalid");
      // shortcut: no idempotency key here (serialized units are kept unique by their codes); add one if double receives are reported (D-026).
      await tx.insert(inventoryMovements).values({ ...base, qty });
    }
    if (input.unitCost !== null) await tx.update(productVariants).set({ cost: input.unitCost }).where(eq(productVariants.id, v.id));
    await audit(tx, actor, { action: "inventory.receive", objectType: "variant", objectId: v.id, branchId: input.branchId, diff: { qty } });
    return { qty };
  }).catch(fail);
}

// Count corrections for non-serialized stock, always with a reason (PRD C-4).
export async function adjustStock(actor: Membership, input: { branchId: string; variantId: string; delta: number; reason: string }) {
  ensure(actor, "inventory.adjust");
  if (!Number.isInteger(input.delta) || input.delta === 0) throw new ServiceError("qtyInvalid");
  return inTenant(actor, async (tx) => {
    await usableBranch(tx, actor, input.branchId);
    const v = await variantFor(tx, input.variantId);
    if (v.isSerialized) throw new ServiceError("useUnits");
    await tx.insert(inventoryMovements).values({ tenantId: actor.tenant.id, branchId: input.branchId, variantId: v.id, kind: "adjust", qty: input.delta, reason: input.reason, actorId: actor.userId });
    await audit(tx, actor, { action: "inventory.adjust", objectType: "variant", objectId: v.id, branchId: input.branchId, diff: { delta: input.delta, reason: input.reason } });
  }).catch(fail);
}

// A lost, stolen or defective serialized unit leaves stock with a reason.
export async function writeOffUnit(actor: Membership, unitId: string, reason: string) {
  ensure(actor, "inventory.adjust");
  requireId(unitId);
  return inTenant(actor, async (tx) => {
    const [unit] = await tx.select().from(inventoryUnits).where(eq(inventoryUnits.id, unitId));
    if (!unit) throw new ServiceError("notFound");
    ensureBranchAccess(actor, unit.branchId);
    const [done] = await tx.update(inventoryUnits).set({ status: "written_off" }).where(and(eq(inventoryUnits.id, unitId), eq(inventoryUnits.status, "in_stock"))).returning({ id: inventoryUnits.id });
    if (!done) throw new ServiceError("unitUnavailable");
    await tx.insert(inventoryMovements).values({ tenantId: actor.tenant.id, branchId: unit.branchId, variantId: unit.variantId, unitId, kind: "adjust", qty: -1, reason, actorId: actor.userId });
    await audit(tx, actor, { action: "inventory.write_off", objectType: "unit", objectId: unitId, branchId: unit.branchId, diff: { reason } });
  });
}

// An in-stock unit at the branch by IMEI or serial number.
async function unitByCode(tx: Tx, branchId: string, code: string) {
  const [unit] = await tx
    .select()
    .from(inventoryUnits)
    .where(and(eq(inventoryUnits.branchId, branchId), eq(inventoryUnits.status, "in_stock"), or(eq(inventoryUnits.imei1, code), eq(inventoryUnits.imei2, code), eq(inventoryUnits.serial, code))));
  return unit;
}

// USER_FLOWS 4, step 1: stock leaves the sending branch; units are in transit and not sellable.
export async function sendTransfer(
  actor: Membership,
  input: { fromBranchId: string; toBranchId: string; lines: { variantId: string; qty: number }[]; unitCodes: string[]; note: string | null },
) {
  ensure(actor, "inventory.transfer");
  if (input.fromBranchId === input.toBranchId) throw new ServiceError("sameBranch");
  if (input.lines.length === 0 && input.unitCodes.length === 0) throw new ServiceError("emptyTransfer");
  return inTenant(actor, async (tx) => {
    await usableBranch(tx, actor, input.fromBranchId);
    requireId(input.toBranchId);
    const [to] = await tx.select().from(branches).where(eq(branches.id, input.toBranchId));
    if (!to?.isActive) throw new ServiceError("notFound");
    const number = await nextNumber(tx, actor.tenant.id, "transfer");
    const [transfer] = await tx
      .insert(transfers)
      .values({ tenantId: actor.tenant.id, number, fromBranchId: input.fromBranchId, toBranchId: input.toBranchId, note: input.note, createdBy: actor.userId })
      .returning({ id: transfers.id });
    const out = { tenantId: actor.tenant.id, branchId: input.fromBranchId, kind: "transfer_out" as const, refType: "transfer", refId: transfer.id, actorId: actor.userId };
    for (const line of input.lines) {
      const v = await variantFor(tx, line.variantId);
      if (v.isSerialized) throw new ServiceError("useUnits");
      if (!(line.qty > 0)) throw new ServiceError("qtyInvalid");
      await tx.insert(transferItems).values({ tenantId: actor.tenant.id, transferId: transfer.id, variantId: v.id, qty: line.qty });
      await tx.insert(inventoryMovements).values({ ...out, variantId: v.id, qty: -line.qty });
    }
    for (const code of new Set(input.unitCodes)) {
      const unit = await unitByCode(tx, input.fromBranchId, code);
      if (!unit) throw new ServiceError("unitUnavailable");
      // Conditional, so a sale or another transfer of the same unit that committed first wins.
      const moved = await tx
        .update(inventoryUnits)
        .set({ status: "in_transit" })
        .where(and(eq(inventoryUnits.id, unit.id), eq(inventoryUnits.status, "in_stock"), eq(inventoryUnits.branchId, input.fromBranchId)))
        .returning({ id: inventoryUnits.id });
      if (moved.length === 0) throw new ServiceError("unitUnavailable");
      await tx.insert(transferItems).values({ tenantId: actor.tenant.id, transferId: transfer.id, variantId: unit.variantId, unitId: unit.id, qty: 1 });
      await tx.insert(inventoryMovements).values({ ...out, variantId: unit.variantId, unitId: unit.id, qty: -1 });
    }
    await audit(tx, actor, { action: "transfer.send", objectType: "transfer", objectId: transfer.id, branchId: input.fromBranchId, diff: { number, to: input.toBranchId } });
    return { id: transfer.id, number };
  }).catch(fail);
}

// USER_FLOWS 4, step 2: the receiving branch books the stock in.
export async function receiveTransfer(actor: Membership, transferId: string) {
  ensure(actor, "inventory.transfer");
  requireId(transferId);
  return inTenant(actor, async (tx) => {
    const [transfer] = await tx.select().from(transfers).where(eq(transfers.id, transferId)).for("update");
    if (!transfer) throw new ServiceError("notFound");
    await usableBranch(tx, actor, transfer.toBranchId);
    if (transfer.status !== "in_transit") throw new ServiceError("alreadyReceived");
    const items = await tx.select().from(transferItems).where(eq(transferItems.transferId, transferId));
    for (const item of items) {
      if (item.unitId) await tx.update(inventoryUnits).set({ status: "in_stock", branchId: transfer.toBranchId }).where(eq(inventoryUnits.id, item.unitId));
      await tx.insert(inventoryMovements).values({
        tenantId: actor.tenant.id,
        branchId: transfer.toBranchId,
        variantId: item.variantId,
        unitId: item.unitId,
        kind: "transfer_in",
        qty: item.qty,
        refType: "transfer",
        refId: transferId,
        actorId: actor.userId,
      });
    }
    await tx.update(transfers).set({ status: "received", receivedBy: actor.userId, receivedAt: new Date() }).where(eq(transfers.id, transferId));
    await audit(tx, actor, { action: "transfer.receive", objectType: "transfer", objectId: transferId, branchId: transfer.toBranchId });
  });
}

export async function listTransfers(actor: Membership) {
  ensure(actor, "inventory.transfer", "inventory.receive");
  return inTenant(actor, async (tx) => {
    const scope = actor.branchIds.length ? or(inArray(transfers.fromBranchId, actor.branchIds), inArray(transfers.toBranchId, actor.branchIds)) : undefined;
    return tx
      .select({
        id: transfers.id,
        number: transfers.number,
        status: transfers.status,
        fromBranchId: transfers.fromBranchId,
        toBranchId: transfers.toBranchId,
        createdAt: transfers.createdAt,
        receivedAt: transfers.receivedAt,
        items: sql<number>`(select coalesce(sum(qty), 0)::int from transfer_items i where i.transfer_id = ${outer(transfers.id)})`,
      })
      .from(transfers)
      .where(scope)
      .orderBy(desc(transfers.createdAt))
      .limit(100);
  });
}

// POS search (PRD E-1): name, SKU, barcode, or an IMEI/serial of a unit in stock at the branch.
export async function searchForSale(actor: Membership, branchId: string, q: string) {
  ensure(actor, "sale.create");
  requireId(branchId);
  ensureBranchAccess(actor, branchId);
  const query = q.trim();
  if (query.length < 2) return [];
  return inTenant(actor, async (tx) => {
    const unit = await unitByCode(tx, branchId, query);
    const where = unit
      ? eq(productVariants.id, unit.variantId)
      : or(ilike(products.name, contains(query)), ilike(productVariants.name, contains(query)), ilike(productVariants.sku, contains(query)), eq(productVariants.barcode, query));
    const rows = await tx
      .select({
        variantId: productVariants.id,
        productName: products.name,
        variantName: productVariants.name,
        sku: productVariants.sku,
        price: productVariants.price,
        isSerialized: products.isSerialized,
        onHand: sql<number>`coalesce((select b.on_hand from inventory_balances b where b.variant_id = ${outer(productVariants.id)} and b.branch_id = ${branchId}), 0)::int`,
      })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(where, eq(productVariants.isActive, true), eq(products.isActive, true)))
      .orderBy(asc(products.name))
      .limit(20);
    const serialized = rows.filter((r) => r.isSerialized).map((r) => r.variantId);
    const units = serialized.length
      ? await tx
          .select({ id: inventoryUnits.id, variantId: inventoryUnits.variantId, imei1: inventoryUnits.imei1, serial: inventoryUnits.serial })
          .from(inventoryUnits)
          .where(and(inArray(inventoryUnits.variantId, serialized), eq(inventoryUnits.branchId, branchId), eq(inventoryUnits.status, "in_stock")))
          .orderBy(asc(inventoryUnits.createdAt))
          .limit(200)
      : [];
    return rows.map((r) => ({
      ...r,
      price: r.price.toString(),
      units: units.filter((u) => u.variantId === r.variantId).map((u) => ({ id: u.id, label: u.imei1 ?? u.serial ?? u.id })),
      matchedUnitId: unit?.variantId === r.variantId ? unit.id : null,
    }));
  });
}

// Branches the actor may pick in forms: active ones in their scope.
export async function myBranches(actor: Membership) {
  return inTenant(actor, (tx) =>
    tx.select({ id: branches.id, name: branches.name }).from(branches).where(and(eq(branches.isActive, true), inScope(actor, branches.id))).orderBy(asc(branches.createdAt)),
  );
}

// Every active branch (transfer destinations).
export function allBranches(actor: Membership) {
  return inTenant(actor, (tx) => tx.select({ id: branches.id, name: branches.name, isActive: branches.isActive }).from(branches).orderBy(asc(branches.createdAt)));
}

