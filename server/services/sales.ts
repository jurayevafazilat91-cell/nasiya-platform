import { createHash } from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { agreements, branches, customers, inventoryMovements, inventoryUnits, productVariants, products, saleItems, saleReturns, sales, scheduleItems, tenants, user } from "@/db/schema";
import { addMonthsClamped, businessDate, dayRange, isIsoDate } from "@/lib/dates";
import { computeAgreement, MAX_INSTALLMENTS, pq294Warnings, type Terms, TermsError } from "@/lib/installments";
import { sum } from "@/lib/money";
import type { Permission } from "@/server/authz/permissions";
import type { Tx } from "@/server/db";
import { agreementPaid } from "@/server/services/agreements";
import { addCash, tillFor } from "@/server/services/cash";
import { audit, ensure, ensureBranchAccess, inScope, inTenant, lockKey, mapPgError, nextNumber, requireId, ServiceError, usableBranch } from "@/server/services/context";
import { insertPayment } from "@/server/services/payments";
import { loadSettings, pq294Rules } from "@/server/services/settings";
import type { Membership } from "@/server/services/tenancy";

// Sales at the till (PRD D, USER_FLOWS 4–5). Prices come from the catalogue, never from the form;
// stock leaves through inventory movements, whose trigger refuses to go below zero (FI-9).

export const SALE_READERS: Permission[] = ["sale.create", "sale.cancel", "sale.return", "report.full"];
export const TEMPLATE_VERSION = "builtin-2026-12-v1";
const MAX_LINES = 50;

export type SaleLine = { variantId: string; unitId?: string | null; qty: number; discount: bigint };
export type InstallmentInput = { markup: bigint; downPayment: bigint; count: number; firstDue: string; downMethod: "cash" | "card" | "transfer" };
export type SaleInput = {
  branchId: string;
  customerId?: string | null;
  type: "cash" | "installment";
  method?: "cash" | "card" | "transfer";
  lines: SaleLine[];
  idempotencyKey: string;
  terms?: InstallmentInput;
};

const STOCK_ERRORS = { inventory_balances_check: "insufficientStock" };

// Lines priced from the catalogue, serialized units locked and checked (in stock, here, this model).
async function priceLines(tx: Tx, branchId: string, lines: SaleLine[]) {
  if (!lines.length || lines.length > MAX_LINES) throw new ServiceError("emptySale");
  lines.forEach((l) => requireId(l.variantId));
  const variantIds = [...new Set(lines.map((l) => l.variantId))];
  const variants = await tx
    .select({ id: productVariants.id, price: productVariants.price, cost: productVariants.cost, active: productVariants.isActive, productActive: products.isActive, serialized: products.isSerialized })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(inArray(productVariants.id, variantIds));
  const unitIds = lines.flatMap((l) => (l.unitId ? [l.unitId] : []));
  unitIds.forEach(requireId);
  if (new Set(unitIds).size !== unitIds.length) throw new ServiceError("unitUnavailable");
  const units = unitIds.length ? await tx.select().from(inventoryUnits).where(inArray(inventoryUnits.id, unitIds)).for("update") : [];
  return lines.map((l) => {
    const v = variants.find((x) => x.id === l.variantId);
    if (!v || !v.active || !v.productActive) throw new ServiceError("inactiveProduct");
    let unitCost = v.cost;
    if (v.serialized) {
      const unit = units.find((u) => u.id === l.unitId);
      if (!l.unitId) throw new ServiceError("unitIdRequired");
      if (!unit || unit.status !== "in_stock" || unit.branchId !== branchId || unit.variantId !== v.id) throw new ServiceError("unitUnavailable");
      unitCost = unit.unitCost;
    } else if (l.unitId) {
      throw new ServiceError("notSerialized");
    }
    const qty = v.serialized ? 1 : l.qty;
    if (!Number.isInteger(qty) || qty < 1 || qty > 1000) throw new ServiceError("qtyInvalid");
    const gross = BigInt(qty) * v.price;
    if (l.discount < 0n || l.discount > gross) throw new ServiceError("discountInvalid");
    return { variantId: v.id, unitId: l.unitId ?? null, qty, unitPrice: v.price, discount: l.discount, lineTotal: gross - l.discount, unitCost };
  });
}

// The contract's terms as printed and hashed (PRD E-3): money as strings, JSON has no bigint.
function snapshotOf(input: {
  store: { name: string; phone: string; address: string };
  branch: string;
  customer: { fullName: string; phone: string; address: string | null };
  lines: { name: string; qty: number; lineTotal: bigint }[];
  terms: Terms;
  calc: ReturnType<typeof computeAgreement>;
  warnings: string[];
  date: string;
  number: number;
}) {
  const { terms, calc } = input;
  return {
    number: input.number,
    date: input.date,
    store: input.store,
    branch: input.branch,
    customer: input.customer,
    lines: input.lines.map((l) => ({ name: l.name, qty: l.qty, lineTotal: l.lineTotal.toString() })),
    cashPrice: terms.cashPrice.toString(),
    markup: terms.markup.toString(),
    total: calc.total.toString(),
    downPayment: terms.downPayment.toString(),
    financed: calc.financed.toString(),
    count: terms.count,
    overpaymentPercent: calc.overpaymentPercent,
    annualMarkupPercent: calc.annualMarkupPercent,
    schedule: calc.items.map((i) => ({ seq: i.seq, dueDate: i.dueDate, amount: i.amount.toString() })),
    warnings: input.warnings,
    templateVersion: TEMPLATE_VERSION,
  };
}
export type TermsSnapshot = ReturnType<typeof snapshotOf>;

// Keys sorted at every level: jsonb reorders keys, so this lets the stored snapshot be re-hashed
// to the hash printed on the contract.
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const entries = Object.entries(v).filter(([, x]) => x !== undefined);
    return `{${entries.sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(",")}}`;
  }
  return JSON.stringify(v);
}
export const termsHash = (snapshot: unknown) => createHash("sha256").update(canonical(snapshot)).digest("hex");

// Preview for the POS (no writes): totals, schedule and PQ-294 warnings for the given terms.
export async function quoteInstallment(actor: Membership, input: { cashPrice: bigint; markup: bigint; downPayment: bigint; count: number; firstDue: string }) {
  ensure(actor, "agreement.create");
  return inTenant(actor, async (tx) => {
    const settings = await loadSettings(tx);
    const terms = checkTerms({ ...input, unit: settings.roundingUnit, startDate: businessDate() });
    const calc = computeTerms(terms);
    const warnings = pq294Warnings(terms, await pq294Rules(tx));
    return { calc, warnings, blocked: warnings.length > 0 && settings.pq294Mode === "block" };
  });
}

function checkTerms(t: Terms) {
  if (!Number.isInteger(t.count) || t.count < 1 || t.count > MAX_INSTALLMENTS) throw new ServiceError("countRange");
  // The first installment falls after the sale and within a year of it.
  if (!isIsoDate(t.firstDue) || t.firstDue <= t.startDate || t.firstDue > addMonthsClamped(t.startDate, 12)) throw new ServiceError("firstDueInvalid");
  return t;
}

function computeTerms(t: Terms) {
  try {
    return computeAgreement(t);
  } catch (e) {
    if (e instanceof TermsError) throw new ServiceError(e.code);
    throw e;
  }
}

export async function completeSale(actor: Membership, input: SaleInput) {
  ensure(actor, "sale.create");
  if (input.type === "installment") ensure(actor, "agreement.create");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(input.idempotencyKey)) throw new ServiceError("badRequest");
  return inTenant(actor, async (tx) => {
    await lockKey(tx, actor.tenant.id, "sale", input.idempotencyKey);
    const [done] = await tx.select({ id: sales.id }).from(sales).where(eq(sales.idempotencyKey, input.idempotencyKey));
    if (done) {
      const [agreement] = await tx.select({ id: agreements.id }).from(agreements).where(eq(agreements.saleId, done.id));
      return { id: done.id, agreementId: agreement?.id ?? null, replay: true };
    }
    const branch = await usableBranch(tx, actor, input.branchId);
    const settings = await loadSettings(tx);
    const lines = await priceLines(tx, input.branchId, input.lines);
    const subtotal = sum(lines.map((l) => BigInt(l.qty) * l.unitPrice));
    const discount = sum(lines.map((l) => l.discount));
    const total = subtotal - discount;
    // Without sale.discount a seller may discount up to the store's limit (PRD D-3).
    if (discount > 0n && !actor.permissions.has("sale.discount") && discount * 100n > BigInt(settings.discountLimitPercent) * subtotal) {
      throw new ServiceError("discountLimit");
    }

    let customer: typeof customers.$inferSelect | undefined;
    if (input.customerId) {
      requireId(input.customerId);
      [customer] = await tx.select().from(customers).where(and(eq(customers.id, input.customerId), isNull(customers.mergedIntoId)));
      if (!customer) throw new ServiceError("notFound");
    }
    const cash = input.type === "cash";
    if (!cash && !customer) throw new ServiceError("customerRequired");
    const method = cash ? (input.method ?? "cash") : null;
    const cashSessionId = method === "cash" ? await tillFor(tx, actor, input.branchId) : null;

    const number = await nextNumber(tx, actor.tenant.id, "sale");
    const [sale] = await tx
      .insert(sales)
      .values({ tenantId: actor.tenant.id, number, branchId: input.branchId, sellerId: actor.userId, customerId: customer?.id ?? null, type: input.type, subtotal, discount, total, method, cashSessionId, idempotencyKey: input.idempotencyKey })
      .returning({ id: sales.id });
    await tx.insert(saleItems).values(lines.map((l) => ({ tenantId: actor.tenant.id, saleId: sale.id, ...l })));
    await tx.insert(inventoryMovements).values(
      lines.map((l) => ({ tenantId: actor.tenant.id, branchId: input.branchId, variantId: l.variantId, unitId: l.unitId, kind: "sale" as const, qty: -l.qty, unitCost: l.unitCost, refType: "sale", refId: sale.id, actorId: actor.userId })),
    );
    const unitIds = lines.flatMap((l) => (l.unitId ? [l.unitId] : []));
    if (unitIds.length) await tx.update(inventoryUnits).set({ status: "sold" }).where(inArray(inventoryUnits.id, unitIds));
    // A fully discounted sale moves no money (the till refuses zero-amount movements).
    if (cashSessionId && total > 0n) await addCash(tx, actor, cashSessionId, { kind: "sale", amount: total, refType: "sale", refId: sale.id });

    let agreementId: string | null = null;
    if (!cash && customer) {
      if (!input.terms) throw new ServiceError("badRequest");
      const today = businessDate();
      const terms = checkTerms({ cashPrice: total, markup: input.terms.markup, downPayment: input.terms.downPayment, count: input.terms.count, firstDue: input.terms.firstDue, unit: settings.roundingUnit, startDate: today });
      const calc = computeTerms(terms);
      const warnings = pq294Warnings(terms, await pq294Rules(tx));
      if (warnings.length && settings.pq294Mode === "block") throw new ServiceError("pq294Blocked");
      const agreementNumber = await nextNumber(tx, actor.tenant.id, "agreement");
      const [store] = await tx.select({ name: tenants.name }).from(tenants);
      const names = await tx
        .select({ id: productVariants.id, product: products.name, variant: productVariants.name })
        .from(productVariants)
        .innerJoin(products, eq(products.id, productVariants.productId))
        .where(inArray(productVariants.id, lines.map((l) => l.variantId)));
      const units = unitIds.length ? await tx.select({ id: inventoryUnits.id, imei1: inventoryUnits.imei1, serial: inventoryUnits.serial }).from(inventoryUnits).where(inArray(inventoryUnits.id, unitIds)) : [];
      const snapshot = snapshotOf({
        number: agreementNumber,
        date: today,
        store: { name: store.name, phone: settings.phone, address: settings.address },
        branch: branch.name,
        customer: { fullName: customer.fullName, phone: customer.phone, address: customer.address },
        lines: lines.map((l) => {
          const n = names.find((x) => x.id === l.variantId)!;
          const unit = units.find((u) => u.id === l.unitId);
          const code = unit ? ` (${unit.imei1 ? `IMEI ${unit.imei1}` : `S/N ${unit.serial}`})` : "";
          return { name: `${n.product}${n.variant ? ` ${n.variant}` : ""}${code}`, qty: l.qty, lineTotal: l.lineTotal };
        }),
        terms,
        calc,
        warnings,
      });
      const [agreement] = await tx
        .insert(agreements)
        .values({
          tenantId: actor.tenant.id,
          number: agreementNumber,
          saleId: sale.id,
          customerId: customer.id,
          branchId: input.branchId,
          cashPrice: total,
          markup: terms.markup,
          total: calc.total,
          downPayment: terms.downPayment,
          financed: calc.financed,
          installmentsCount: terms.count,
          firstDueDate: terms.firstDue,
          roundingUnit: terms.unit,
          warnings,
          termsSnapshot: snapshot,
          termsHash: termsHash(snapshot),
          templateVersion: TEMPLATE_VERSION,
          createdBy: actor.userId,
        })
        .returning({ id: agreements.id });
      agreementId = agreement.id;
      await tx.insert(scheduleItems).values(calc.items.map((i) => ({ tenantId: actor.tenant.id, agreementId: agreement.id, seq: i.seq, dueDate: i.dueDate, amount: i.amount })));
      // The down payment is taken at the till with the sale and fills item 0 (DECISIONS D-023).
      if (terms.downPayment > 0n) {
        await insertPayment(tx, actor, { agreementId: agreement.id, branchId: input.branchId, customerId: customer.id, amount: terms.downPayment, method: input.terms.downMethod, idempotencyKey: `${input.idempotencyKey}-down`, note: null });
      }
    }
    await audit(tx, actor, { action: "sale.create", objectType: "sale", objectId: sale.id, branchId: input.branchId, diff: { number, type: input.type, total: total.toString(), discount: discount.toString() } });
    return { id: sale.id, agreementId, replay: false };
  }).catch((e) => mapPgError(e, STOCK_ERRORS));
}

async function lockSale(tx: Tx, actor: Membership, id: string) {
  requireId(id);
  const [sale] = await tx.select().from(sales).where(eq(sales.id, id)).for("update");
  if (!sale) throw new ServiceError("notFound");
  ensureBranchAccess(actor, sale.branchId);
  return sale;
}

// Stock (and serialized units) back to the sale's branch.
async function restock(tx: Tx, actor: Membership, sale: { id: string; branchId: string }, lines: (typeof saleItems.$inferSelect)[], refType: string, refId: string) {
  await tx.insert(inventoryMovements).values(
    lines.map((l) => ({ tenantId: actor.tenant.id, branchId: sale.branchId, variantId: l.variantId, unitId: l.unitId, kind: "return" as const, qty: l.qty, unitCost: l.unitCost, refType, refId, actorId: actor.userId })),
  );
  const unitIds = lines.flatMap((l) => (l.unitId ? [l.unitId] : []));
  if (unitIds.length) await tx.update(inventoryUnits).set({ status: "in_stock", branchId: sale.branchId }).where(inArray(inventoryUnits.id, unitIds));
}

// PRD D-5: whole lines of a cash sale come back; the money goes back the way it was paid.
export async function returnSaleLines(actor: Membership, saleId: string, itemIds: string[], reason: string) {
  ensure(actor, "sale.return");
  itemIds.forEach(requireId);
  if (!itemIds.length) throw new ServiceError("emptyReturn");
  return inTenant(actor, async (tx) => {
    const sale = await lockSale(tx, actor, saleId);
    if (sale.type !== "cash") throw new ServiceError("returnInstallment");
    if (sale.status === "cancelled" || sale.status === "returned") throw new ServiceError("saleClosed");
    const all = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    const lines = all.filter((l) => itemIds.includes(l.id));
    if (lines.length !== new Set(itemIds).size || lines.some((l) => l.returnId)) throw new ServiceError("lineReturned");
    const amount = sum(lines.map((l) => l.lineTotal));
    const cashSessionId = sale.method === "cash" ? await tillFor(tx, actor, sale.branchId) : null;
    const number = await nextNumber(tx, actor.tenant.id, "return");
    const [ret] = await tx
      .insert(saleReturns)
      .values({ tenantId: actor.tenant.id, number, saleId, amount, method: sale.method!, cashSessionId, reason, actorId: actor.userId })
      .returning({ id: saleReturns.id });
    await tx.update(saleItems).set({ returnId: ret.id }).where(inArray(saleItems.id, lines.map((l) => l.id)));
    await restock(tx, actor, sale, lines, "sale_return", ret.id);
    if (cashSessionId && amount > 0n) await addCash(tx, actor, cashSessionId, { kind: "return", amount: -amount, refType: "sale_return", refId: ret.id });
    const allBack = all.every((l) => l.returnId || itemIds.includes(l.id));
    await tx.update(sales).set({ status: allBack ? "returned" : "partially_returned" }).where(eq(sales.id, saleId));
    await audit(tx, actor, { action: "sale.return", objectType: "sale", objectId: saleId, branchId: sale.branchId, diff: { return: number, amount: amount.toString(), lines: lines.length, reason } });
    return { id: ret.id, number, amount };
  });
}

// USER_FLOWS 7: an installment sale is cancelled only while nothing is paid on it; a down payment
// taken at the till is reversed first (payment.reverse), so the money trail stays explicit.
export async function cancelInstallmentSale(actor: Membership, saleId: string, reason: string) {
  ensure(actor, "sale.cancel");
  return inTenant(actor, async (tx) => {
    const sale = await lockSale(tx, actor, saleId);
    if (sale.type !== "installment") throw new ServiceError("badRequest");
    if (sale.status !== "completed") throw new ServiceError("saleClosed");
    const [a] = await tx.select({ id: agreements.id, status: agreements.status, paid: agreementPaid }).from(agreements).where(eq(agreements.saleId, saleId)).for("update", { of: agreements });
    if (!a || a.status === "cancelled") throw new ServiceError("saleClosed");
    if (a.paid > 0n) throw new ServiceError("paymentsExist");
    const now = new Date();
    await tx.update(agreements).set({ status: "cancelled", cancelledAt: now, cancelReason: reason }).where(eq(agreements.id, a.id));
    await tx.update(sales).set({ status: "cancelled", cancelledAt: now, cancelReason: reason }).where(eq(sales.id, saleId));
    const lines = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    await restock(tx, actor, sale, lines, "sale_cancel", saleId);
    await audit(tx, actor, { action: "sale.cancel", objectType: "sale", objectId: saleId, branchId: sale.branchId, diff: { number: sale.number, reason } });
  });
}

// Sellers without report, cancel or return rights see only their own sales.
const ownSalesOnly = (actor: Membership) => !actor.permissions.has("report.full") && !actor.permissions.has("sale.cancel") && !actor.permissions.has("sale.return");

export async function listSales(actor: Membership, filter: { from: string; to: string; type?: "cash" | "installment" }) {
  ensure(actor, ...SALE_READERS);
  const { start, end } = dayRange(filter.from, filter.to);
  const onlyMine = ownSalesOnly(actor);
  return inTenant(actor, (tx) =>
    tx
      .select({ id: sales.id, number: sales.number, type: sales.type, status: sales.status, total: sales.total, method: sales.method, createdAt: sales.createdAt, customerName: customers.fullName, sellerName: user.name, branchName: branches.name })
      .from(sales)
      .leftJoin(customers, eq(customers.id, sales.customerId))
      .leftJoin(user, eq(user.id, sales.sellerId))
      .innerJoin(branches, eq(branches.id, sales.branchId))
      .where(and(inScope(actor, sales.branchId), gte(sales.createdAt, start), lt(sales.createdAt, end), filter.type ? eq(sales.type, filter.type) : undefined, onlyMine ? eq(sales.sellerId, actor.userId) : undefined))
      .orderBy(desc(sales.createdAt))
      .limit(500),
  );
}

export async function getSale(actor: Membership, id: string) {
  ensure(actor, ...SALE_READERS);
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [s] = await tx
      .select({ sale: sales, customerName: customers.fullName, sellerName: user.name, branchName: branches.name })
      .from(sales)
      .leftJoin(customers, eq(customers.id, sales.customerId))
      .leftJoin(user, eq(user.id, sales.sellerId))
      .innerJoin(branches, eq(branches.id, sales.branchId))
      .where(eq(sales.id, id));
    if (!s || (ownSalesOnly(actor) && s.sale.sellerId !== actor.userId)) throw new ServiceError("notFound");
    ensureBranchAccess(actor, s.sale.branchId);
    const lines = await tx
      .select({ id: saleItems.id, name: products.name, variant: productVariants.name, sku: productVariants.sku, imei: inventoryUnits.imei1, serial: inventoryUnits.serial, qty: saleItems.qty, unitPrice: saleItems.unitPrice, discount: saleItems.discount, lineTotal: saleItems.lineTotal, returnId: saleItems.returnId, warrantyMonths: products.warrantyMonths })
      .from(saleItems)
      .innerJoin(productVariants, eq(productVariants.id, saleItems.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .leftJoin(inventoryUnits, eq(inventoryUnits.id, saleItems.unitId))
      .where(eq(saleItems.saleId, id));
    const returns = await tx.select().from(saleReturns).where(eq(saleReturns.saleId, id)).orderBy(desc(saleReturns.createdAt));
    const [agreement] = await tx.select({ id: agreements.id, number: agreements.number, status: agreements.status }).from(agreements).where(eq(agreements.saleId, id));
    return { ...s, lines, returns, agreement: agreement ?? null };
  });
}
