import { createHash } from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { agreements, customers, payments, productVariants, products, saleItems, saleReturns, sales, scheduleItems, tenants } from "@/db/schema";
import { addMonthsClamped, businessDate, dayRange, isIsoDate } from "@/lib/dates";
import { isValidImei, serialLabel } from "@/lib/imei";
import { computeAgreement, MAX_INSTALLMENTS, pq294Warnings, type Terms, TermsError } from "@/lib/installments";
import { sum } from "@/lib/money";
import type { Tx } from "@/server/db";
import { agreementPaid } from "@/server/services/agreements";
import { audit, inTenant, LIST_LIMIT, lockKey, nextNumber, requireId, ServiceError } from "@/server/services/context";
import { liveCustomer } from "@/server/services/customers";
import { insertPayment } from "@/server/services/payments";
import { loadSettings, pq294Rules } from "@/server/services/settings";
import type { Membership } from "@/server/services/tenancy";

// Sales at the till (PRD D, USER_FLOWS 5–6). Prices come from the catalogue, never from the form.

export const TEMPLATE_VERSION = "builtin-2026-12-v2";
const MAX_LINES = 50;

export type SaleLine = { variantId: string; serial?: string | null; qty: number; discount: bigint };
export type InstallmentInput = { markup: bigint; downPayment: bigint; count: number; firstDue: string; downMethod: "cash" | "card" | "transfer" };
export type SaleInput = {
  customerId?: string | null;
  type: "cash" | "installment";
  method?: "cash" | "card" | "transfer";
  lines: SaleLine[];
  idempotencyKey: string;
  terms?: InstallmentInput;
  resold?: string[]; // serial numbers the seller knows were sold before
};
export type SoldBefore = { serial: string; saleId: string; number: number; date: string };

const sameSerial = (serial: string) => serial.trim().toUpperCase();

// Lines priced from the catalogue. A product sold by IMEI or serial number needs that code: it is
// printed on the receipt and in the contract.
async function priceLines(tx: Tx, lines: SaleLine[]) {
  if (!lines.length || lines.length > MAX_LINES) throw new ServiceError("emptySale");
  lines.forEach((l) => requireId(l.variantId));
  const variantIds = [...new Set(lines.map((l) => l.variantId))];
  const variants = await tx
    .select({ id: productVariants.id, price: productVariants.price, cost: productVariants.cost, active: productVariants.isActive, productActive: products.isActive, serialized: products.isSerialized })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(inArray(productVariants.id, variantIds));
  const serials = lines.flatMap((l) => (l.serial?.trim() ? [sameSerial(l.serial)] : []));
  if (new Set(serials).size !== serials.length) throw new ServiceError("serialRepeated");
  return lines.map((l) => {
    const v = variants.find((x) => x.id === l.variantId);
    if (!v || !v.active || !v.productActive) throw new ServiceError("inactiveProduct");
    const serial = v.serialized ? (l.serial?.trim() ?? "") : null;
    if (serial === "") throw new ServiceError("serialRequired");
    // Fifteen digits are an IMEI, so a typing mistake shows in the check digit.
    if (serial && (serial.length > 40 || (/^\d{15}$/.test(serial) && !isValidImei(serial)))) throw new ServiceError("imeiInvalid");
    const qty = v.serialized ? 1 : l.qty;
    if (!Number.isInteger(qty) || qty < 1 || qty > 1000) throw new ServiceError("qtyInvalid");
    const gross = BigInt(qty) * v.price;
    if (l.discount < 0n || l.discount > gross) throw new ServiceError("discountInvalid");
    return { variantId: v.id, serial, qty, unitPrice: v.price, discount: l.discount, lineTotal: gross - l.discount, unitCost: v.cost };
  });
}

// Devices of this cart that an earlier sale still holds: neither returned nor cancelled. The latest sale of each.
// shortcut: reads every line of the store; past some 100 000 of them add an index on (tenant_id, upper(serial)).
async function soldBefore(tx: Tx, serials: string[]): Promise<SoldBefore[]> {
  if (!serials.length) return [];
  const rows = await tx
    .select({ serial: sql<string>`upper(${saleItems.serial})`, saleId: sales.id, number: sales.number, createdAt: sales.createdAt })
    .from(saleItems)
    .innerJoin(sales, eq(sales.id, saleItems.saleId))
    .where(and(inArray(sql`upper(${saleItems.serial})`, serials.map(sameSerial)), isNull(saleItems.returnId), ne(sales.status, "cancelled")))
    .orderBy(desc(sales.number));
  return serials.flatMap((serial) => {
    const last = rows.find((r) => r.serial === sameSerial(serial));
    return last ? [{ serial, saleId: last.saleId, number: last.number, date: businessDate(last.createdAt) }] : [];
  });
}

// The contract's terms as printed and hashed (PRD E-3): money as strings, JSON has no bigint.
function snapshotOf(input: {
  store: { name: string; phone: string; address: string };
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
// Contracts made before D-029 also name the branch.
export type TermsSnapshot = ReturnType<typeof snapshotOf> & { branch?: string };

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
  return inTenant(actor, async (tx) => {
    const settings = await loadSettings(tx);
    const terms = checkTerms({ ...input, unit: settings.roundingUnit, startDate: businessDate() });
    const calc = computeTerms(terms);
    const warnings = pq294Warnings(terms, await pq294Rules(tx, terms.startDate));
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
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(input.idempotencyKey)) throw new ServiceError("badRequest");
  const downKey = `${input.idempotencyKey}-down`;
  return inTenant(actor, async (tx) => {
    await lockKey(tx, actor.tenant.id, "sale", input.idempotencyKey);
    const [done] = await tx.select().from(sales).where(eq(sales.idempotencyKey, input.idempotencyKey));
    if (done) {
      const [agreement] = await tx.select().from(agreements).where(eq(agreements.saleId, done.id));
      // The first answer was lost and the cart changed since: opening the first sale would hide the difference.
      const sold = await tx.select().from(saleItems).where(eq(saleItems.saleId, done.id));
      const [down] = await tx.select({ method: payments.method }).from(payments).where(eq(payments.idempotencyKey, downKey));
      const cart = (lines: SaleLine[]) => lines.map((l) => `${l.variantId} ${l.serial?.trim() || l.qty} ${l.discount}`).sort().join("\n");
      const same =
        done.type === input.type &&
        done.customerId === (input.customerId ?? null) &&
        (done.type === "installment" || done.method === (input.method ?? "cash")) &&
        cart(sold) === cart(input.lines) &&
        (!agreement || (agreement.markup === input.terms?.markup && agreement.downPayment === input.terms.downPayment && agreement.installmentsCount === input.terms.count && agreement.firstDueDate === input.terms.firstDue)) &&
        (!down || down.method === input.terms?.downMethod);
      if (!same) throw new ServiceError("keyReused");
      return { id: done.id, agreementId: agreement?.id ?? null, replay: true };
    }
    const settings = await loadSettings(tx);
    const lines = await priceLines(tx, input.lines);
    const subtotal = sum(lines.map((l) => BigInt(l.qty) * l.unitPrice));
    const discount = sum(lines.map((l) => l.discount));
    const total = subtotal - discount;
    // Discounts go up to the store's limit (PRD D-3).
    if (discount * 100n > BigInt(settings.discountLimitPercent) * subtotal) {
      throw new ServiceError("discountLimit");
    }

    let customer: typeof customers.$inferSelect | undefined;
    if (input.customerId) {
      requireId(input.customerId);
      [customer] = await tx.select().from(customers).where(and(eq(customers.id, input.customerId), liveCustomer)).for("share");
      if (!customer) throw new ServiceError("notFound");
    }
    const cash = input.type === "cash";
    if (!cash && !customer) throw new ServiceError("customerRequired");
    const method = cash ? (input.method ?? "cash") : null;

    const number = await nextNumber(tx, actor.tenant.id, "sale");
    // Only after the number: its row is locked until the commit, so two sales of one store never check at the same time.
    const again = await soldBefore(tx, lines.flatMap((l) => l.serial ?? []));
    const known = (input.resold ?? []).map(sameSerial);
    if (again.some((s) => !known.includes(sameSerial(s.serial)))) throw new ServiceError("serialSold", again);
    const [sale] = await tx
      .insert(sales)
      .values({ tenantId: actor.tenant.id, number, sellerId: actor.userId, customerId: customer?.id ?? null, type: input.type, subtotal, discount, total, method, idempotencyKey: input.idempotencyKey })
      .returning({ id: sales.id });
    await tx.insert(saleItems).values(lines.map((l) => ({ tenantId: actor.tenant.id, saleId: sale.id, ...l })));

    let agreementId: string | null = null;
    if (!cash && customer) {
      if (!input.terms) throw new ServiceError("badRequest");
      const today = businessDate();
      const terms = checkTerms({ cashPrice: total, markup: input.terms.markup, downPayment: input.terms.downPayment, count: input.terms.count, firstDue: input.terms.firstDue, unit: settings.roundingUnit, startDate: today });
      const calc = computeTerms(terms);
      const warnings = pq294Warnings(terms, await pq294Rules(tx, terms.startDate));
      if (warnings.length && settings.pq294Mode === "block") throw new ServiceError("pq294Blocked");
      const agreementNumber = await nextNumber(tx, actor.tenant.id, "agreement");
      const [store] = await tx.select({ name: tenants.name }).from(tenants);
      const names = await tx
        .select({ id: productVariants.id, product: products.name, variant: productVariants.name })
        .from(productVariants)
        .innerJoin(products, eq(products.id, productVariants.productId))
        .where(inArray(productVariants.id, lines.map((l) => l.variantId)));
      const snapshot = snapshotOf({
        number: agreementNumber,
        date: today,
        store: { name: store.name, phone: settings.phone, address: settings.address },
        customer: { fullName: customer.fullName, phone: customer.phone, address: customer.address },
        lines: lines.map((l) => {
          const n = names.find((x) => x.id === l.variantId)!;
          const code = l.serial ? ` (${serialLabel(l.serial)})` : "";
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
        await insertPayment(tx, actor, { agreementId: agreement.id, customerId: customer.id, amount: terms.downPayment, method: input.terms.downMethod, idempotencyKey: downKey, note: null });
      }
    }
    await audit(tx, actor, { action: "sale.create", objectType: "sale", objectId: sale.id, diff: { number, type: input.type, total: total.toString(), discount: discount.toString(), ...(again.length && { resold: again.map((s) => s.serial) }) } });
    return { id: sale.id, agreementId, replay: false };
  });
}

async function lockSale(tx: Tx, id: string) {
  requireId(id);
  const [sale] = await tx.select().from(sales).where(eq(sales.id, id)).for("update");
  if (!sale) throw new ServiceError("notFound");
  return sale;
}

// PRD D-5: whole lines of a cash sale come back; the money goes back the way it was paid.
export async function returnSaleLines(actor: Membership, saleId: string, itemIds: string[], reason: string) {
  itemIds.forEach(requireId);
  if (!itemIds.length) throw new ServiceError("emptyReturn");
  return inTenant(actor, async (tx) => {
    const sale = await lockSale(tx, saleId);
    if (sale.type !== "cash") throw new ServiceError("returnInstallment");
    if (sale.status === "cancelled" || sale.status === "returned") throw new ServiceError("saleClosed");
    const all = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    const lines = all.filter((l) => itemIds.includes(l.id));
    if (lines.length !== new Set(itemIds).size || lines.some((l) => l.returnId)) throw new ServiceError("lineReturned");
    const amount = sum(lines.map((l) => l.lineTotal));
    const number = await nextNumber(tx, actor.tenant.id, "return");
    const [ret] = await tx
      .insert(saleReturns)
      .values({ tenantId: actor.tenant.id, number, saleId, amount, method: sale.method!, reason, actorId: actor.userId })
      .returning({ id: saleReturns.id });
    await tx.update(saleItems).set({ returnId: ret.id }).where(inArray(saleItems.id, lines.map((l) => l.id)));
    const allBack = all.every((l) => l.returnId || itemIds.includes(l.id));
    await tx.update(sales).set({ status: allBack ? "returned" : "partially_returned" }).where(eq(sales.id, saleId));
    await audit(tx, actor, { action: "sale.return", objectType: "sale", objectId: saleId, diff: { return: number, amount: amount.toString(), lines: lines.length, reason } });
    return { id: ret.id, number, amount };
  });
}

// USER_FLOWS 9: an installment sale is cancelled only while nothing is paid on it; a down payment
// taken at the till is reversed first (payment.reverse), so the money trail stays explicit.
export async function cancelInstallmentSale(actor: Membership, saleId: string, reason: string) {
  return inTenant(actor, async (tx) => {
    const sale = await lockSale(tx, saleId);
    if (sale.type !== "installment") throw new ServiceError("badRequest");
    if (sale.status !== "completed") throw new ServiceError("saleClosed");
    const [a] = await tx.select({ id: agreements.id, status: agreements.status }).from(agreements).where(eq(agreements.saleId, saleId)).for("update");
    if (!a || a.status === "cancelled") throw new ServiceError("saleClosed");
    // A statement of its own: the one that waits for the lock does not see a payment recorded meanwhile.
    const [{ paid }] = await tx.select({ paid: agreementPaid }).from(agreements).where(eq(agreements.id, a.id));
    if (paid > 0n) throw new ServiceError("paymentsExist");
    const now = new Date();
    await tx.update(agreements).set({ status: "cancelled", cancelledAt: now, cancelReason: reason }).where(eq(agreements.id, a.id));
    await tx.update(sales).set({ status: "cancelled", cancelledAt: now, cancelReason: reason }).where(eq(sales.id, saleId));
    await audit(tx, actor, { action: "sale.cancel", objectType: "sale", objectId: saleId, diff: { number: sale.number, reason } });
  });
}

export async function listSales(actor: Membership, filter: { from: string; to: string; type?: "cash" | "installment"; limit?: number }) {
  const { start, end } = dayRange(filter.from, filter.to);
  return inTenant(actor, (tx) =>
    tx
      .select({ id: sales.id, number: sales.number, type: sales.type, status: sales.status, total: sales.total, method: sales.method, createdAt: sales.createdAt, customerName: customers.fullName })
      .from(sales)
      .leftJoin(customers, eq(customers.id, sales.customerId))
      .where(and(gte(sales.createdAt, start), lt(sales.createdAt, end), filter.type ? eq(sales.type, filter.type) : undefined))
      .orderBy(desc(sales.createdAt))
      .limit(filter.limit ?? LIST_LIMIT),
  );
}

export async function getSale(actor: Membership, id: string) {
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [s] = await tx
      .select({ sale: sales, customerName: customers.fullName })
      .from(sales)
      .leftJoin(customers, eq(customers.id, sales.customerId))
      .where(eq(sales.id, id));
    if (!s) throw new ServiceError("notFound");
    const lines = await tx
      .select({ id: saleItems.id, name: products.name, variant: productVariants.name, sku: productVariants.sku, serial: saleItems.serial, qty: saleItems.qty, unitPrice: saleItems.unitPrice, discount: saleItems.discount, lineTotal: saleItems.lineTotal, returnId: saleItems.returnId, warrantyMonths: products.warrantyMonths })
      .from(saleItems)
      .innerJoin(productVariants, eq(productVariants.id, saleItems.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(eq(saleItems.saleId, id));
    const returns = await tx.select().from(saleReturns).where(eq(saleReturns.saleId, id)).orderBy(desc(saleReturns.createdAt));
    const [agreement] = await tx.select({ id: agreements.id, number: agreements.number, status: agreements.status }).from(agreements).where(eq(agreements.saleId, id));
    return { ...s, lines, returns, agreement: agreement ?? null };
  });
}
