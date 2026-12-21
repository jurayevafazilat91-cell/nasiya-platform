import { and, desc, eq, gte, inArray, lt, lte, ne, sql } from "drizzle-orm";
import {
  agreements,
  branches,
  customers,
  inventoryBalances,
  inventoryUnits,
  paymentReversals,
  payments,
  productVariants,
  products,
  refunds,
  saleItems,
  saleReturns,
  sales,
  scheduleItems,
  user,
} from "@/db/schema";
import { addDays, BUSINESS_TZ, businessDate, daysBetween, dayRange, formatDate, formatDateTime } from "@/lib/dates";
import { sum } from "@/lib/money";
import { agreementOverdue, agreementPaid, itemPaid, paidOf } from "@/server/services/agreements";
import { audit, ensure, inScope, inTenant, outer } from "@/server/services/context";
import type { Membership } from "@/server/services/tenancy";

// Reports (PRD J). Every figure is computed from the ledger tables at request time, so a report
// always agrees with the documents it is built from. Money is whole UZS as bigint.

const big = (v: unknown) => BigInt((v as string | null) ?? 0);
const sumOf = (column: unknown) => sql<string>`coalesce(sum(${column}), 0)`.mapWith(big);
// The zone is a constant written into the SQL: as a parameter, GROUP BY would not match the select.
const dayOf = (column: unknown) => sql<string>`to_char((${column} at time zone ${sql.raw(`'${BUSINESS_TZ}'`)})::date, 'YYYY-MM-DD')`;
const notReversed = sql`not exists (select 1 from payment_reversals r where r.payment_id = ${outer(payments.id)})`;
const oldestOverdue = (today: string) =>
  sql<string | null>`(select min(si.due_date)::text from installment_schedule_items si where si.agreement_id = ${outer(agreements.id)} and si.due_date < ${today} and si.amount > ${paidOf(sql`si.id`)})`;

// Every day from `from` to `to`, so charts show days without sales as zero.
function days(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

// Open debt by agreement, with the age of its oldest overdue item (PRD J-3).
// shortcut: computed per agreement in one query and summed here; fine for thousands of agreements,
// a nightly snapshot table would be the upgrade for much larger stores.
async function openDebt(tx: Parameters<Parameters<typeof inTenant>[1]>[0], actor: Membership, today: string) {
  const rows = await tx
    .select({ id: agreements.id, total: agreements.total, paid: agreementPaid, overdue: agreementOverdue(today), oldest: oldestOverdue(today) })
    .from(agreements)
    .where(and(inScope(actor, agreements.branchId), inArray(agreements.status, ["active", "disputed"])));
  const aging = { d1_7: 0n, d8_30: 0n, d31: 0n };
  for (const r of rows) {
    if (!r.oldest || r.overdue <= 0n) continue;
    const late = daysBetween(r.oldest, today);
    if (late <= 7) aging.d1_7 += r.overdue;
    else if (late <= 30) aging.d8_30 += r.overdue;
    else aging.d31 += r.overdue;
  }
  return {
    receivable: sum(rows.map((r) => r.total - r.paid)),
    overdue: sum(rows.map((r) => r.overdue)),
    overdueAgreements: rows.filter((r) => r.overdue > 0n).length,
    activeAgreements: rows.length,
    aging,
  };
}

// The store overview (PRD B-1): today, the last 7 days, debt and stock.
export async function dashboard(actor: Membership) {
  ensure(actor, "report.full");
  const today = businessDate();
  const weekStart = addDays(today, -6);
  const week = dayRange(weekStart, today);
  const todayRange = dayRange(today, today);
  return inTenant(actor, async (tx) => {
    const saleDay = dayOf(sales.createdAt);
    const byDay = await tx
      .select({ day: saleDay, total: sumOf(sales.total), count: sql<number>`count(*)::int` })
      .from(sales)
      .where(and(inScope(actor, sales.branchId), ne(sales.status, "cancelled"), gte(sales.createdAt, week.start), lt(sales.createdAt, week.end)))
      .groupBy(saleDay);
    const [collected] = await tx
      .select({ total: sumOf(payments.amount) })
      .from(payments)
      .where(and(inScope(actor, payments.branchId), ne(payments.method, "credit"), gte(payments.receivedAt, todayRange.start), lt(payments.receivedAt, todayRange.end)));
    const [reversedToday] = await tx
      .select({ total: sumOf(payments.amount) })
      .from(paymentReversals)
      .innerJoin(payments, eq(payments.id, paymentReversals.paymentId))
      .where(and(inScope(actor, payments.branchId), ne(payments.method, "credit"), gte(paymentReversals.createdAt, todayRange.start), lt(paymentReversals.createdAt, todayRange.end)));
    const [due] = await tx
      .select({ total: sumOf(sql`${scheduleItems.amount} - ${itemPaid}`) })
      .from(scheduleItems)
      .innerJoin(agreements, eq(agreements.id, scheduleItems.agreementId))
      .where(and(inScope(actor, agreements.branchId), inArray(agreements.status, ["active", "disputed"]), eq(scheduleItems.dueDate, today)));
    const [pending] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(agreements)
      .where(and(inScope(actor, agreements.branchId), eq(agreements.status, "pending")));
    const [low] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(inventoryBalances)
      .where(and(inScope(actor, inventoryBalances.branchId), sql`${inventoryBalances.lowStock} > 0`, lte(inventoryBalances.onHand, inventoryBalances.lowStock)));
    const todaySales = byDay.find((d) => d.day === today);
    return {
      today,
      salesTotal: todaySales?.total ?? 0n,
      salesCount: todaySales?.count ?? 0,
      collected: collected.total - reversedToday.total,
      dueToday: due.total,
      pendingAgreements: pending.n,
      lowStock: low.n,
      week: days(weekStart, today).map((d) => ({ day: d, total: byDay.find((x) => x.day === d)?.total ?? 0n })),
      ...(await openDebt(tx, actor, today)),
    };
  });
}

export async function salesReport(actor: Membership, from: string, to: string) {
  ensure(actor, "report.full");
  const { start, end } = dayRange(from, to);
  const showCost = actor.permissions.has("cost.view");
  return inTenant(actor, async (tx) => {
    const inRange = and(inScope(actor, sales.branchId), ne(sales.status, "cancelled"), gte(sales.createdAt, start), lt(sales.createdAt, end));
    const saleDay = dayOf(sales.createdAt);
    const [totals] = await tx
      .select({ count: sql<number>`count(*)::int`, subtotal: sumOf(sales.subtotal), discount: sumOf(sales.discount), total: sumOf(sales.total) })
      .from(sales)
      .where(inRange);
    const [returned] = await tx
      .select({ total: sumOf(saleReturns.amount) })
      .from(saleReturns)
      .innerJoin(sales, eq(sales.id, saleReturns.saleId))
      .where(and(inScope(actor, sales.branchId), gte(saleReturns.createdAt, start), lt(saleReturns.createdAt, end)));
    const byDay = await tx.select({ day: saleDay, total: sumOf(sales.total) }).from(sales).where(inRange).groupBy(saleDay);
    const byType = await tx.select({ type: sales.type, count: sql<number>`count(*)::int`, total: sumOf(sales.total) }).from(sales).where(inRange).groupBy(sales.type);
    const bySeller = await tx
      .select({ name: user.name, count: sql<number>`count(*)::int`, total: sumOf(sales.total) })
      .from(sales)
      .innerJoin(user, eq(user.id, sales.sellerId))
      .where(inRange)
      .groupBy(user.name)
      .orderBy(desc(sumOf(sales.total)));
    const lineRange = and(inRange, sql`${saleItems.returnId} is null`);
    const topProducts = await tx
      .select({
        name: products.name,
        variant: productVariants.name,
        qty: sql<number>`sum(${saleItems.qty})::int`,
        revenue: sumOf(saleItems.lineTotal),
        margin: sql<string>`coalesce(sum(${saleItems.lineTotal} - ${saleItems.qty} * ${saleItems.unitCost}), 0)`.mapWith(big),
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .innerJoin(productVariants, eq(productVariants.id, saleItems.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(lineRange)
      .groupBy(products.name, productVariants.name)
      .orderBy(desc(sumOf(saleItems.lineTotal)))
      .limit(20);
    const margin = sum(topProducts.map((p) => p.margin));
    const [allMargin] = showCost
      ? await tx
          .select({ total: sql<string>`coalesce(sum(${saleItems.lineTotal} - ${saleItems.qty} * ${saleItems.unitCost}), 0)`.mapWith(big) })
          .from(saleItems)
          .innerJoin(sales, eq(sales.id, saleItems.saleId))
          .where(lineRange)
      : [{ total: margin }];
    return {
      ...totals,
      returned: returned.total,
      net: totals.total - returned.total,
      margin: showCost ? allMargin.total : null,
      byDay: days(from, to).map((d) => ({ day: d, total: byDay.find((x) => x.day === d)?.total ?? 0n })),
      byType,
      bySeller,
      topProducts: topProducts.map((p) => ({ ...p, margin: showCost ? p.margin : null })),
    };
  });
}

// Money in and out (cash basis): what a cashier may see with report.view (PRD J-2). A payment
// counts on the day it was received and its reversal on the day it was reversed, as in the till,
// so a past day's report never changes.
export async function collectionsReport(actor: Membership, from: string, to: string) {
  ensure(actor, "report.view", "report.full");
  const { start, end } = dayRange(from, to);
  return inTenant(actor, async (tx) => {
    const inRange = and(inScope(actor, payments.branchId), gte(payments.receivedAt, start), lt(payments.receivedAt, end));
    const byMethod = await tx.select({ method: payments.method, count: sql<number>`count(*)::int`, total: sumOf(payments.amount) }).from(payments).where(inRange).groupBy(payments.method);
    const byCashier = await tx
      .select({ name: user.name, count: sql<number>`count(*)::int`, total: sumOf(payments.amount) })
      .from(payments)
      .innerJoin(user, eq(user.id, payments.cashierId))
      .where(and(inRange, ne(payments.method, "credit")))
      .groupBy(user.name);
    const [reversed] = await tx
      .select({ count: sql<number>`count(*)::int`, total: sumOf(payments.amount) })
      .from(paymentReversals)
      .innerJoin(payments, eq(payments.id, paymentReversals.paymentId))
      .where(and(inScope(actor, payments.branchId), ne(payments.method, "credit"), gte(paymentReversals.createdAt, start), lt(paymentReversals.createdAt, end)));
    const [refunded] = await tx
      .select({ total: sumOf(refunds.amount) })
      .from(refunds)
      .where(and(inScope(actor, refunds.branchId), gte(refunds.createdAt, start), lt(refunds.createdAt, end)));
    const cashSales = await tx
      .select({ method: sales.method, total: sumOf(sales.total) })
      .from(sales)
      .where(and(inScope(actor, sales.branchId), eq(sales.type, "cash"), ne(sales.status, "cancelled"), gte(sales.createdAt, start), lt(sales.createdAt, end)))
      .groupBy(sales.method);
    const money = byMethod.filter((m) => m.method !== "credit");
    return { byMethod, byCashier, reversed, refunded: refunded.total, cashSales, total: sum(money.map((m) => m.total)) - reversed.total };
  });
}

export async function receivablesReport(actor: Membership) {
  ensure(actor, "report.full");
  const today = businessDate();
  return inTenant(actor, async (tx) => {
    const debt = await openDebt(tx, actor, today);
    const worst = await tx
      .select({ id: agreements.id, number: agreements.number, customerName: customers.fullName, overdue: agreementOverdue(today), oldest: oldestOverdue(today) })
      .from(agreements)
      .innerJoin(customers, eq(customers.id, agreements.customerId))
      .where(and(inScope(actor, agreements.branchId), inArray(agreements.status, ["active", "disputed"]), sql`${agreementOverdue(today)} > 0`))
      .orderBy(desc(agreementOverdue(today)))
      .limit(50);
    return { ...debt, worst: worst.map((w) => ({ ...w, daysLate: w.oldest ? daysBetween(w.oldest, today) : 0 })) };
  });
}

// Stock on hand by branch; its value at cost only with cost.view (PRD J-4).
export async function inventoryReport(actor: Membership) {
  ensure(actor, "report.full");
  const showCost = actor.permissions.has("cost.view");
  return inTenant(actor, async (tx) => {
    const rows = await tx
      .select({ branchName: branches.name, items: sql<number>`coalesce(sum(${inventoryBalances.onHand}), 0)::int`, value: sumOf(sql`${inventoryBalances.onHand} * ${productVariants.cost}`) })
      .from(inventoryBalances)
      .innerJoin(branches, eq(branches.id, inventoryBalances.branchId))
      .innerJoin(productVariants, eq(productVariants.id, inventoryBalances.variantId))
      .where(inScope(actor, inventoryBalances.branchId))
      .groupBy(branches.name);
    const low = await tx
      .select({ branchName: branches.name, name: products.name, variant: productVariants.name, onHand: inventoryBalances.onHand, lowStock: inventoryBalances.lowStock })
      .from(inventoryBalances)
      .innerJoin(branches, eq(branches.id, inventoryBalances.branchId))
      .innerJoin(productVariants, eq(productVariants.id, inventoryBalances.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(inScope(actor, inventoryBalances.branchId), sql`${inventoryBalances.lowStock} > 0`, lte(inventoryBalances.onHand, inventoryBalances.lowStock)))
      .limit(100);
    const [inTransit] = await tx.select({ n: sql<number>`count(*)::int` }).from(inventoryUnits).where(and(inScope(actor, inventoryUnits.branchId), eq(inventoryUnits.status, "in_transit")));
    return { byBranch: rows.map((r) => ({ ...r, value: showCost ? r.value : null })), low, inTransit: inTransit.n };
  });
}

// PQ-294 monitor (COMPLIANCE_RESEARCH): how many agreements carried each warning.
export async function pq294Report(actor: Membership, from: string, to: string) {
  ensure(actor, "report.full");
  const { start, end } = dayRange(from, to);
  return inTenant(actor, async (tx) => {
    const rows = await tx
      .select({ warnings: agreements.warnings, explained: agreements.warningsExplained, status: agreements.status })
      .from(agreements)
      .where(and(inScope(actor, agreements.branchId), ne(agreements.status, "cancelled"), gte(agreements.createdAt, start), lt(agreements.createdAt, end)));
    const count = (w: string) => rows.filter((r) => r.warnings.includes(w)).length;
    return { total: rows.length, withWarnings: rows.filter((r) => r.warnings.length > 0).length, term: count("term"), priceCap: count("priceCap"), markupCap: count("markupCap") };
  });
}

// CSV export (PRD J-5), owner only, recorded in the audit log.
export const EXPORTS = ["sales", "payments", "agreements"] as const;
export type ExportKind = (typeof EXPORTS)[number];

// A cell that starts like a formula is prefixed so spreadsheets show it as text (CSV injection).
const cell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  // Plain numbers stay numbers: negative amounts (reversals) are data, not formulas.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows: unknown[][]) => `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;

export async function exportCsv(actor: Membership, kind: ExportKind, from: string, to: string) {
  ensure(actor, "export.data");
  const { start, end } = dayRange(from, to);
  return inTenant(actor, async (tx) => {
    let rows: unknown[][];
    if (kind === "sales") {
      const data = await tx
        .select({ number: sales.number, createdAt: sales.createdAt, type: sales.type, status: sales.status, branch: branches.name, seller: user.name, customer: customers.fullName, subtotal: sales.subtotal, discount: sales.discount, total: sales.total, method: sales.method })
        .from(sales)
        .innerJoin(branches, eq(branches.id, sales.branchId))
        .leftJoin(user, eq(user.id, sales.sellerId))
        .leftJoin(customers, eq(customers.id, sales.customerId))
        .where(and(inScope(actor, sales.branchId), gte(sales.createdAt, start), lt(sales.createdAt, end)))
        .orderBy(sales.number);
      rows = [["number", "date", "type", "status", "branch", "seller", "customer", "subtotal", "discount", "total", "method"], ...data.map((d) => [d.number, formatDateTime(d.createdAt), d.type, d.status, d.branch, d.seller, d.customer, d.subtotal, d.discount, d.total, d.method])];
    } else if (kind === "payments") {
      const data = await tx
        .select({ number: payments.number, receivedAt: payments.receivedAt, agreement: agreements.number, customer: customers.fullName, amount: payments.amount, method: payments.method, reference: payments.reference, reversed: sql<boolean>`not ${notReversed}` })
        .from(payments)
        .innerJoin(agreements, eq(agreements.id, payments.agreementId))
        .innerJoin(customers, eq(customers.id, payments.customerId))
        .where(and(inScope(actor, payments.branchId), gte(payments.receivedAt, start), lt(payments.receivedAt, end)))
        .orderBy(payments.number);
      rows = [["number", "date", "agreement", "customer", "amount", "method", "reference", "reversed"], ...data.map((d) => [d.number, formatDateTime(d.receivedAt), d.agreement, d.customer, d.amount, d.method, d.reference, d.reversed ? "yes" : "no"])];
    } else {
      const today = businessDate();
      const data = await tx
        .select({ number: agreements.number, createdAt: agreements.createdAt, status: agreements.status, customer: customers.fullName, cashPrice: agreements.cashPrice, markup: agreements.markup, total: agreements.total, count: agreements.installmentsCount, paid: agreementPaid, overdue: agreementOverdue(today), warnings: agreements.warnings })
        .from(agreements)
        .innerJoin(customers, eq(customers.id, agreements.customerId))
        .where(and(inScope(actor, agreements.branchId), gte(agreements.createdAt, start), lt(agreements.createdAt, end)))
        .orderBy(agreements.number);
      rows = [
        ["number", "date", "status", "customer", "cash_price", "markup", "total", "installments", "paid", "remaining", "overdue", "pq294_warnings"],
        ...data.map((d) => [d.number, formatDate(businessDate(d.createdAt)), d.status, d.customer, d.cashPrice, d.markup, d.total, d.count, d.paid, d.total - d.paid, d.overdue, d.warnings.join(" ")]),
      ];
    }
    await audit(tx, actor, { action: "export.csv", objectType: "export", objectId: actor.tenant.id, diff: { kind, from, to, rows: rows.length - 1 } });
    return { filename: `${kind}-${from}-${to}.csv`, csv: toCsv(rows) };
  });
}
