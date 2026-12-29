import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, ne, not, or, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  agreements,
  customers,
  paymentReversals,
  payments,
  productVariants,
  products,
  reconciliationMarks,
  refunds,
  saleItems,
  saleReturns,
  sales,
  scheduleItems,
} from "@/db/schema";
import { CALENDAR_DAYS, calendarRows, DUE_BACK } from "@/lib/dashboard";
import { addDays, addMonthsClamped, BUSINESS_TZ, businessDate, daysBetween, dayRange, formatDate, formatDateTime, quarterStart } from "@/lib/dates";
import { registryNotice } from "@/lib/installments";
import { sum } from "@/lib/money";
import { formatPhone } from "@/lib/validation";
import { agreementOverdue, agreementPaid, balances, owed, paidItems } from "@/server/services/agreements";
import { audit, inTenant, outer } from "@/server/services/context";
import type { PaymentMethod } from "@/server/services/payments";
import type { Tx } from "@/server/db";
import type { Membership } from "@/server/services/tenancy";

// Reports (PRD J). Every figure is computed from the ledger tables at request time, so a report
// always agrees with the documents it is built from. Money is whole UZS as bigint.

const big = (v: unknown) => BigInt((v as string | null) ?? 0);
const sumOf = (column: unknown) => sql<string>`coalesce(sum(${column}), 0)`.mapWith(big);
// The zone is a constant written into the SQL: as a parameter, GROUP BY would not match the select.
const dayOf = (column: unknown) => sql<string>`to_char((${column} at time zone ${sql.raw(`'${BUSINESS_TZ}'`)})::date, 'YYYY-MM-DD')`;
const notReversed = sql`not exists (select 1 from payment_reversals r where r.payment_id = ${outer(payments.id)})`;

// Every day from `from` to `to`, so charts show days without sales as zero.
function days(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

// Open debt of the store, with the age of each agreement's oldest overdue item (PRD J-3).
async function openDebt(tx: Tx, today: string) {
  const b = balances(tx, today);
  const count = (which: SQL) => sql<number>`(count(*) filter (where ${which}))::int`;
  // The limits of lib/dashboard agingOf. A customer with several late agreements of one age counts once.
  const days = sql`${today}::date - ${b.oldest}`;
  const late = (which: SQL) => ({ total: sql<string>`coalesce(sum(${b.overdue}) filter (where ${which}), 0)`.mapWith(big), customers: sql<number>`(count(distinct ${b.customerId}) filter (where ${which}))::int` });
  const [debt] = await tx
    .select({
      receivable: sql<string>`coalesce(sum(${b.total} - ${b.paid}), 0)`.mapWith(big),
      overdue: sumOf(b.overdue),
      overdueAgreements: count(sql`${b.overdue} > 0`),
      activeAgreements: count(sql`${b.total} > ${b.paid}`),
      agreements: sql<number>`count(*)::int`, // with those already paid off
      d1_7: late(sql`${days} <= 7`),
      d8_30: late(sql`${days} between 8 and 30`),
      d31: late(sql`${days} > 30`),
    })
    .from(b);
  const { d1_7, d8_30, d31, ...totals } = debt;
  return { ...totals, aging: { d1_7, d8_30, d31 } };
}

// The four figures and the week of the store's start page (PRD B-1).
export async function dashboard(actor: Membership) {
  const today = businessDate();
  const weekStart = addDays(today, -6);
  const week = dayRange(weekStart, today);
  const { start, end } = dayRange(today, today);
  const isToday = (column: AnyPgColumn) => and(gte(column, start), lt(column, end));
  // Money in or out today, all of it and the part in cash.
  const money = (amount: AnyPgColumn, method: AnyPgColumn) => ({ total: sumOf(amount), cash: sql<string>`coalesce(sum(${amount}) filter (where ${method} = 'cash'), 0)`.mapWith(big) });
  return inTenant(actor, async (tx) => {
    const saleDay = dayOf(sales.createdAt);
    const byDay = await tx
      .select({ day: saleDay, total: sumOf(sales.total), count: sql<number>`count(*)::int` })
      .from(sales)
      .where(and(ne(sales.status, "cancelled"), gte(sales.createdAt, week.start), lt(sales.createdAt, week.end)))
      .groupBy(saleDay);
    const [paid] = await tx.select(money(payments.amount, payments.method)).from(payments).where(and(ne(payments.method, "credit"), isToday(payments.receivedAt)));
    const [reversed] = await tx
      .select(money(payments.amount, payments.method))
      .from(paymentReversals)
      .innerJoin(payments, eq(payments.id, paymentReversals.paymentId))
      .where(and(ne(payments.method, "credit"), isToday(paymentReversals.createdAt)));
    // Instalment sales have no method: their money comes in as payments.
    const [sold] = await tx.select(money(sales.total, sales.method)).from(sales).where(isToday(sales.createdAt));
    const [returned] = await tx.select(money(saleReturns.amount, saleReturns.method)).from(saleReturns).where(isToday(saleReturns.createdAt));
    const [refunded] = await tx.select(money(refunds.amount, refunds.method)).from(refunds).where(isToday(refunds.createdAt));
    const pendingAgreements = await tx
      .select({ id: agreements.id, number: agreements.number, customerName: customers.fullName })
      .from(agreements)
      .innerJoin(customers, eq(customers.id, agreements.customerId))
      .where(eq(agreements.status, "pending"))
      .orderBy(agreements.number);
    const todaySales = byDay.find((d) => d.day === today);
    return {
      today,
      salesTotal: todaySales?.total ?? 0n,
      salesCount: todaySales?.count ?? 0,
      collected: paid.total - reversed.total,
      // Negative when more cash was handed back than taken in.
      cash: sold.cash + paid.cash - reversed.cash - returned.cash - refunded.cash,
      pendingAgreements,
      week: days(weekStart, today).map((d) => ({ day: d, total: byDay.find((x) => x.day === d)?.total ?? 0n })),
      ...(await openDebt(tx, today)),
    };
  });
}

// Who has to pay: one row per agreement with money due up to `ahead` days ahead (null: whenever), the longest
// overdue first. The amount is everything due up to today or, when nothing is due yet, the next instalment.
export async function dueRows(tx: Tx, today: string, ahead: number | null, limit: number, which?: SQL) {
  const b = balances(tx, today);
  const rows = await tx
    .select({
      id: agreements.id,
      number: agreements.number,
      disputed: sql<boolean>`${agreements.status} = 'disputed'`,
      customerId: agreements.customerId,
      customerName: customers.fullName,
      amount: agreementOverdue(sql`greatest(${today}::date, ${b.nextDue}) + 1`),
      dueDate: sql<string>`${b.nextDue}::text`,
      matches: sql<number>`count(*) over ()::int`,
    })
    .from(b)
    .innerJoin(agreements, eq(agreements.id, b.id))
    .innerJoin(customers, eq(customers.id, agreements.customerId))
    .where(and(ahead === null ? sql`${b.nextDue} is not null` : sql`${b.nextDue} <= ${addDays(today, ahead)}`, which))
    .orderBy(b.nextDue, agreements.number)
    .limit(limit);
  return { total: rows[0]?.matches ?? 0, items: rows.map((r) => ({ ...r, days: daysBetween(r.dueDate, today) })) };
}

// Whether a reminder can go out through the store's bot (reminders.ts remind).
const byTelegram = sql<boolean>`${customers.telegramChatId} is not null and coalesce((${customers.consent} ->> 'telegram')::boolean, false) and exists (select 1 from telegram_bots b where b.token is not null)`;

// "Who has to pay" on the start page: the agreements with a payment in the days of the calendar that begins on
// `first`, laid out by lib/dashboard calendarRows. Everything owed up to today is one payment, and so is everything
// paid on one day; each later instalment is its own. The seller can go from `from` to `to`; other days are asked
// for when they are opened, so nobody is left out however large the store is.
export async function dueCalendar(actor: Membership, first?: string) {
  const today = businessDate();
  const month = `${today.slice(0, 8)}01`;
  const from = addMonthsClamped(month, -1);
  const to = addDays(addMonthsClamped(month, 3), -1);
  const start = first ?? addDays(today, -DUE_BACK);
  const last = addDays(start, CALENDAR_DAYS - 1);
  return inTenant(actor, async (tx) => {
    const p = paidItems(tx);
    const received = sql`coalesce(${p.paid}, 0)`.mapWith(big);
    const paidOn = dayOf(p.at);
    const open = gt(scheduleItems.amount, received);
    const items = await tx
      .select({ agreementId: scheduleItems.agreementId, seq: scheduleItems.seq, dueDate: scheduleItems.dueDate, amount: scheduleItems.amount, received, paidOn })
      .from(scheduleItems)
      .innerJoin(agreements, eq(agreements.id, scheduleItems.agreementId))
      .leftJoin(p, eq(p.itemId, scheduleItems.id))
      // What is late is one sum in earlier days too, so all of it is read. Item 0 is the down payment, taken at the
      // sale: nothing to plan once it is paid.
      .where(and(owed, or(and(open, lte(scheduleItems.dueDate, last > today ? last : today)), and(not(open), gt(scheduleItems.seq, 0), gte(paidOn, start), lte(paidOn, last)))))
      .orderBy(asc(scheduleItems.dueDate), agreements.number, scheduleItems.seq);
    const byAgreement = new Map<string, { seq: number; dueDate: string; amount: bigint; paidOn: string | null }[]>();
    for (const { agreementId, received, ...item } of items) {
      const left = item.amount - received;
      const payment = left > 0n ? { ...item, amount: left, paidOn: null } : item;
      const list = byAgreement.get(agreementId) ?? [];
      byAgreement.set(agreementId, list);
      const same = list.find((p) => p.paidOn === payment.paidOn && (p.paidOn || (p.dueDate <= today && payment.dueDate <= today)));
      if (!same) list.push(payment);
      else {
        same.amount += payment.amount;
        if (same.paidOn) same.seq = payment.seq;
      }
    }
    const seen = calendarRows([...byAgreement].map(([id, payments]) => ({ id, payments })), start, today);
    const rows = await tx
      .select({
        id: agreements.id,
        number: agreements.number,
        disputed: sql<boolean>`${agreements.status} = 'disputed'`,
        count: agreements.installmentsCount,
        customerId: agreements.customerId,
        customerName: customers.fullName,
        phone: customers.phone,
        telegram: byTelegram,
        product: sql<string>`(select string_agg(p.name, ', ' order by si.line_total desc) from sale_items si join product_variants v on v.id = si.variant_id join products p on p.id = v.product_id where si.sale_id = ${agreements.saleId})`,
      })
      .from(agreements)
      .innerJoin(customers, eq(customers.id, agreements.customerId))
      .where(inArray(agreements.id, seen.map((r) => r.id)))
      .orderBy(agreements.number);
    return { from, to, today, agreements: rows.map((r) => ({ ...r, phoneText: formatPhone(r.phone), payments: byAgreement.get(r.id)! })) };
  });
}
export type DueAgreement = Awaited<ReturnType<typeof dueCalendar>>["agreements"][number];

export async function salesReport(actor: Membership, from: string, to: string) {
  const { start, end } = dayRange(from, to);
  return inTenant(actor, async (tx) => {
    const inRange = and(ne(sales.status, "cancelled"), gte(sales.createdAt, start), lt(sales.createdAt, end));
    const saleDay = dayOf(sales.createdAt);
    const [totals] = await tx
      .select({ count: sql<number>`count(*)::int`, subtotal: sumOf(sales.subtotal), discount: sumOf(sales.discount), total: sumOf(sales.total) })
      .from(sales)
      .where(inRange);
    const [returned] = await tx
      .select({ total: sumOf(saleReturns.amount) })
      .from(saleReturns)
      .where(and(gte(saleReturns.createdAt, start), lt(saleReturns.createdAt, end)));
    const byDay = await tx
      .select({ day: saleDay, total: sumOf(sales.total), count: sql<number>`count(*)::int`, customerName: sql<string | null>`max(${customers.fullName})` })
      .from(sales)
      .leftJoin(customers, eq(customers.id, sales.customerId))
      .where(inRange)
      .groupBy(saleDay);
    const byType = await tx.select({ type: sales.type, count: sql<number>`count(*)::int`, total: sumOf(sales.total) }).from(sales).where(inRange).groupBy(sales.type);
    // Goods that came back are neither sold nor a profit.
    const lineRange = and(inRange, sql`${saleItems.returnId} is null`);
    const margin = sql<string>`coalesce(sum(${saleItems.lineTotal} - ${saleItems.qty} * ${saleItems.unitCost}), 0)`.mapWith(big);
    const topProducts = await tx
      .select({
        name: products.name,
        variant: productVariants.name,
        qty: sql<number>`sum(${saleItems.qty})::int`,
        revenue: sumOf(saleItems.lineTotal),
        margin,
        positions: sql<number>`count(*) over ()::int`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .innerJoin(productVariants, eq(productVariants.id, saleItems.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(lineRange)
      .groupBy(products.name, productVariants.name)
      .orderBy(desc(sumOf(saleItems.lineTotal)))
      .limit(10);
    const [kept] = await tx
      .select({ revenue: sumOf(saleItems.lineTotal), margin })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .where(lineRange);
    return {
      ...totals,
      returned: returned.total,
      net: totals.total - returned.total,
      ...kept, // what the margin and the products are a share of
      byDay: days(from, to).map((d) => byDay.find((x) => x.day === d) ?? { day: d, total: 0n, count: 0, customerName: null }),
      byType,
      topProducts,
      positions: topProducts[0]?.positions ?? 0,
    };
  });
}

// Sales, returns, profit and money received for several periods in one query, by the same rules as salesReport and
// collectionsReport (a test holds them equal).
export async function periodTotals(actor: Membership, periods: { from: string; to: string }[]) {
  const row = ({ from, to }: { from: string; to: string }, i: number) => {
    const { start, end } = dayRange(from, to);
    const within = (column: string) => sql`${sql.raw(column)} >= ${start.toISOString()}::timestamptz and ${sql.raw(column)} < ${end.toISOString()}::timestamptz`;
    const sold = sql`s.status <> 'cancelled' and ${within("s.created_at")}`;
    return sql`select ${i}::int as i,
      (select count(*)::int from sales s where ${sold}) as count,
      (select coalesce(sum(s.total), 0)::text from sales s where ${sold}) as total,
      (select coalesce(sum(r.amount), 0)::text from sale_returns r where ${within("r.created_at")}) as returned,
      (select coalesce(sum(l.line_total - l.qty * l.unit_cost), 0)::text from sale_items l join sales s on s.id = l.sale_id where l.return_id is null and ${sold}) as margin,
      ((select coalesce(sum(p.amount), 0) from payments p where p.method <> 'credit' and ${within("p.created_at")})
        - (select coalesce(sum(p.amount), 0) from payment_reversals v join payments p on p.id = v.payment_id where p.method <> 'credit' and ${within("v.created_at")}))::text as collected`;
  };
  const { rows } = await inTenant(actor, (tx) => tx.execute<{ i: number; count: number; total: string; returned: string; margin: string; collected: string }>(sql.join(periods.map(row), sql` union all `)));
  return rows
    .sort((a, b) => a.i - b.i)
    .map((r) => ({ count: r.count, total: big(r.total), returned: big(r.returned), margin: big(r.margin), collected: big(r.collected) }));
}
export type PeriodTotals = Awaited<ReturnType<typeof periodTotals>>[number];

// Turnover and instalment sales of this quarter and the last one, against the thresholds of the Central Bank's
// registry (PRD J-4, D-043). An estimate: instalment sales count with their markup in both figures, goods that came
// back on the day they came back, and sales made outside this system are unknown.
export async function quarterReport(actor: Membership, today = businessDate()) {
  const current = quarterStart(today);
  return inTenant(actor, async (tx) => {
    const quarter = async (from: string) => {
      const next = addMonthsClamped(from, 3);
      const to = addDays(next, -1);
      const { start, end } = dayRange(from, to);
      const [sold] = await tx
        .select({ cash: sql<string>`coalesce(sum(${sales.total}) filter (where ${sales.type} = 'cash'), 0)`.mapWith(big), installment: sumOf(agreements.total) })
        .from(sales)
        .leftJoin(agreements, eq(agreements.saleId, sales.id))
        .where(and(ne(sales.status, "cancelled"), gte(sales.createdAt, start), lt(sales.createdAt, end)));
      const [returned] = await tx.select({ total: sumOf(saleReturns.amount) }).from(saleReturns).where(and(gte(saleReturns.createdAt, start), lt(saleReturns.createdAt, end)));
      const turnover = sold.cash + sold.installment - returned.total;
      // By the draft of the Central Bank's procedure: the 20th of the month after the quarter.
      return { from, to, turnover, installment: sold.installment, notice: registryNotice(turnover, sold.installment), applyBy: addDays(next, 19) };
    };
    return [await quarter(current), await quarter(addMonthsClamped(current, -3))];
  });
}

// Money in and out (cash basis, PRD J-2). A payment counts on the day it was received and its
// reversal on the day it was reversed, so a past day's report never changes. `listed` is what the list of
// payments shows under each filter, without the reversed ones; "all" adds up money only, not credit.
export async function collectionsReport(actor: Membership, from: string, to: string) {
  const { start, end } = dayRange(from, to);
  return inTenant(actor, async (tx) => {
    const inRange = and(gte(payments.receivedAt, start), lt(payments.receivedAt, end));
    const only = (which: SQL) => ({ count: sql<number>`(count(*) filter (where ${which}))::int`, total: sql<string>`coalesce(sum(${payments.amount}) filter (where ${which}), 0)`.mapWith(big) });
    // Joined, not payments.ts unreconciledSql: that one is looked up per payment, for each of these sums.
    const live = isNull(paymentReversals.paymentId);
    const received = await tx
      .select({ method: payments.method, total: sumOf(payments.amount), live: only(live), unreconciled: only(sql`${live} and ${reconciliationMarks.paymentId} is null and ${payments.method} in ('card', 'transfer')`) })
      .from(payments)
      .leftJoin(paymentReversals, eq(paymentReversals.paymentId, payments.id))
      .leftJoin(reconciliationMarks, eq(reconciliationMarks.paymentId, payments.id))
      .where(inRange)
      .groupBy(payments.method);
    const reversed = await tx
      .select({ method: payments.method, count: sql<number>`count(*)::int`, total: sumOf(payments.amount) })
      .from(paymentReversals)
      .innerJoin(payments, eq(payments.id, paymentReversals.paymentId))
      .where(and(ne(payments.method, "credit"), gte(paymentReversals.createdAt, start), lt(paymentReversals.createdAt, end)))
      .groupBy(payments.method);
    const [refunded] = await tx
      .select({ total: sumOf(refunds.amount) })
      .from(refunds)
      .where(and(gte(refunds.createdAt, start), lt(refunds.createdAt, end)));
    const sold = await tx
      .select({ method: sales.method, total: sumOf(sales.total) })
      .from(sales)
      .where(and(eq(sales.type, "cash"), ne(sales.status, "cancelled"), gte(sales.createdAt, start), lt(sales.createdAt, end)))
      .groupBy(sales.method);
    const returned = await tx
      .select({ method: saleReturns.method, total: sumOf(saleReturns.amount) })
      .from(saleReturns)
      .where(and(gte(saleReturns.createdAt, start), lt(saleReturns.createdAt, end)))
      .groupBy(saleReturns.method);
    const money = received.filter((m) => m.method !== "credit");
    // What came in minus what went back in the period, whenever the first happened.
    type Sums = { method: string | null; total: bigint }[];
    const of = (rows: Sums, method: string) => rows.find((r) => r.method === method)?.total ?? 0n;
    const net = (came: Sums, back: Sums) =>
      (["cash", "card", "transfer"] as const)
        .map((method) => ({ method, total: of(came, method) - of(back, method) }))
        .filter((m) => m.total !== 0n)
        .sort((a, b) => (a.total < b.total ? 1 : -1));
    const byMethod = net(received, reversed);
    const count = (rows: { count: number }[]) => rows.reduce((n, r) => n + r.count, 0);
    const listed: Partial<Record<PaymentMethod | "all" | "unreconciled", { count: number; total: bigint }>> = {
      ...Object.fromEntries(received.map((r) => [r.method, r.live])),
      all: { count: count(received.map((r) => r.live)), total: sum(money.map((r) => r.live.total)) },
      unreconciled: { count: count(received.map((r) => r.unreconciled)), total: sum(received.map((r) => r.unreconciled.total)) },
    };
    return {
      listed,
      byMethod,
      reversed: { count: count(reversed), total: sum(reversed.map((r) => r.total)) },
      refunded: refunded.total,
      cashSales: net(sold, returned),
      total: sum(byMethod.map((m) => m.total)),
    };
  });
}

export async function receivablesReport(actor: Membership) {
  const today = businessDate();
  return inTenant(actor, async (tx) => {
    const debt = await openDebt(tx, today);
    const b = balances(tx, today);
    const worst = await tx
      .select({
        id: agreements.id,
        number: agreements.number,
        disputed: sql<boolean>`${agreements.status} = 'disputed'`,
        customerName: customers.fullName,
        phone: customers.phone,
        telegram: byTelegram,
        overdue: b.overdue,
        oldest: sql<string>`${b.oldest}::text`,
        // With what falls due today: the sum a reminder names (reminders.ts remind).
        due: agreementOverdue(addDays(today, 1)),
      })
      .from(b)
      .innerJoin(agreements, eq(agreements.id, b.id))
      .innerJoin(customers, eq(customers.id, agreements.customerId))
      .where(gt(b.overdue, 0n))
      .orderBy(desc(b.overdue))
      .limit(50);
    return { ...debt, worst: worst.map((w) => ({ ...w, daysLate: daysBetween(w.oldest, today) })) };
  });
}

// CSV export (PRD J-5), recorded in the audit log.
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
  const { start, end } = dayRange(from, to);
  return inTenant(actor, async (tx) => {
    let rows: unknown[][];
    if (kind === "sales") {
      const data = await tx
        .select({ number: sales.number, createdAt: sales.createdAt, type: sales.type, status: sales.status, customer: customers.fullName, subtotal: sales.subtotal, discount: sales.discount, total: sales.total, method: sales.method })
        .from(sales)
        .leftJoin(customers, eq(customers.id, sales.customerId))
        .where(and(gte(sales.createdAt, start), lt(sales.createdAt, end)))
        .orderBy(sales.number);
      rows = [["number", "date", "type", "status", "customer", "subtotal", "discount", "total", "method"], ...data.map((d) => [d.number, formatDateTime(d.createdAt), d.type, d.status, d.customer, d.subtotal, d.discount, d.total, d.method])];
    } else if (kind === "payments") {
      const data = await tx
        .select({ number: payments.number, receivedAt: payments.receivedAt, agreement: agreements.number, customer: customers.fullName, amount: payments.amount, method: payments.method, reference: payments.reference, reversed: sql<boolean>`not ${notReversed}` })
        .from(payments)
        .innerJoin(agreements, eq(agreements.id, payments.agreementId))
        .innerJoin(customers, eq(customers.id, payments.customerId))
        .where(and(gte(payments.receivedAt, start), lt(payments.receivedAt, end)))
        .orderBy(payments.number);
      rows = [["number", "date", "agreement", "customer", "amount", "method", "reference", "reversed"], ...data.map((d) => [d.number, formatDateTime(d.receivedAt), d.agreement, d.customer, d.amount, d.method, d.reference, d.reversed ? "yes" : "no"])];
    } else {
      const today = businessDate();
      const data = await tx
        .select({ number: agreements.number, createdAt: agreements.createdAt, status: agreements.status, customer: customers.fullName, cashPrice: agreements.cashPrice, markup: agreements.markup, total: agreements.total, count: agreements.installmentsCount, paid: agreementPaid, overdue: agreementOverdue(today), warnings: agreements.warnings })
        .from(agreements)
        .innerJoin(customers, eq(customers.id, agreements.customerId))
        .where(and(gte(agreements.createdAt, start), lt(agreements.createdAt, end)))
        .orderBy(agreements.number);
      rows = [
        ["number", "date", "status", "customer", "cash_price", "markup", "total", "installments", "paid", "remaining", "overdue", "pq294_warnings"],
        ...data.map((d) => [d.number, formatDate(businessDate(d.createdAt)), d.status, d.customer, d.cashPrice, d.markup, d.total, d.count, d.paid, ...(d.status === "cancelled" ? [0n, 0n] : [d.total - d.paid, d.overdue]), d.warnings.join(" ")]),
      ];
    }
    await audit(tx, actor, { action: "export.csv", objectType: "export", objectId: actor.tenant.id, diff: { kind, from, to, rows: rows.length - 1 } });
    return { filename: `${kind}-${from}-${to}.csv`, csv: toCsv(rows) };
  });
}
