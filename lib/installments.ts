// Installment math (docs/DATA_MODEL.md "Schedule algorithm", "Payment allocation algorithm").
// Pure and deterministic: the server computes every amount here, never the client or a model.
import { addMonthsClamped } from "@/lib/dates";
import { percent } from "@/lib/money";

export const ROUNDING_UNITS = [1, 100, 500, 1000, 5000, 10000] as const;
export const MAX_INSTALLMENTS = 60;

export type Terms = {
  cashPrice: bigint; // sale total
  markup: bigint; // ≥ 0, disclosed
  downPayment: bigint; // 0 … total
  count: number; // number of monthly installments, 1 … 60
  firstDue: string; // YYYY-MM-DD
  unit: number; // rounding unit (D-007)
  startDate: string; // business date of the sale: the down payment is due then
};

export type ScheduleItem = { seq: number; dueDate: string; amount: bigint };

export class TermsError extends Error {
  constructor(readonly code: "downPaymentRange" | "financedTooSmall" | "countRange" | "nothingFinanced") {
    super(code);
  }
}

// D-007: amounts rounded down to `unit`, the last installment absorbs the remainder; when the
// financed amount is smaller than count × unit the unit falls back to 1 soʻm.
export function buildSchedule(financed: bigint, count: number, unit: number, firstDue: string): ScheduleItem[] {
  if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS) throw new TermsError("countRange");
  const n = BigInt(count);
  if (financed < n) throw new TermsError("financedTooSmall");
  const u = financed < n * BigInt(unit) ? 1n : BigInt(unit);
  const base = (financed / n / u) * u;
  return Array.from({ length: count }, (_, i) => ({
    seq: i + 1,
    dueDate: addMonthsClamped(firstDue, i),
    amount: i < count - 1 ? base : financed - base * (n - 1n),
  }));
}

// The whole agreement: totals, the schedule and the disclosure figures (PRD F-1…F-3). The down
// payment is item 0 (due on the sale date), so it is collected and allocated like any installment.
export function computeAgreement(t: Terms) {
  const total = t.cashPrice + t.markup;
  if (t.markup < 0n || t.downPayment < 0n || t.downPayment > total) throw new TermsError("downPaymentRange");
  const financed = total - t.downPayment;
  // F-2: a down payment equal to the total is simply a paid sale, not an agreement.
  if (financed === 0n) throw new TermsError("nothingFinanced");
  const installments = buildSchedule(financed, t.count, t.unit, t.firstDue);
  const items = t.downPayment > 0n ? [{ seq: 0, dueDate: t.startDate, amount: t.downPayment }, ...installments] : installments;
  return {
    total,
    financed,
    items,
    overpayment: t.markup,
    overpaymentPercent: percent(t.markup, t.cashPrice),
    annualMarkupPercent: annualMarkupPercent(t),
  };
}

// Markup per year relative to the part of the cash price not paid up front. Used only for the
// PQ-294 warning (Q-L1 is open with counsel), so it is a disclosure figure, not a legal rate.
function annualMarkupPercent(t: Terms): string | null {
  const principal = t.cashPrice - t.downPayment;
  if (principal <= 0n) return null;
  return percent(t.markup * 12n, principal * BigInt(t.count));
}

export type Pq294Rules = { maxMonths: number; maxAnnualMarkupPercent: number; bhm: bigint | null; maxBhm: number };
export const DEFAULT_PQ294: Pq294Rules = { maxMonths: 12, maxAnnualMarkupPercent: 50, bhm: null, maxBhm: 250 };
export type Pq294Warning = "term" | "priceCap" | "markupCap";

// PRD F-4: term over 12 months, price over 250 BHM, annualized markup over the threshold. Integer
// comparisons only. No BHM configured → the price check is skipped (the page says so).
export function pq294Warnings(t: Pick<Terms, "cashPrice" | "markup" | "downPayment" | "count">, rules: Pq294Rules): Pq294Warning[] {
  const warnings: Pq294Warning[] = [];
  if (t.count > rules.maxMonths) warnings.push("term");
  if (rules.bhm !== null && t.cashPrice > rules.bhm * BigInt(rules.maxBhm)) warnings.push("priceCap");
  const principal = t.cashPrice - t.downPayment;
  if (t.markup > 0n) {
    const over = principal <= 0n || t.markup * 12n * 100n > BigInt(rules.maxAnnualMarkupPercent) * principal * BigInt(t.count);
    if (over) warnings.push("markupCap");
  }
  return warnings;
}

// PQ-294 3(к): a quarter's turnover above this together with this share of instalment sales, or more, means the
// Central Bank's registry. "near" comes before it: from 80% of the turnover and 40% in instalments.
export const REGISTRY = { turnover: 500_000_000n, sharePercent: 50n };
export type RegistryNotice = "ok" | "near" | "over";

export function registryNotice(turnover: bigint, installment: bigint): RegistryNotice {
  const share = (percent: bigint) => installment * 100n >= turnover * percent;
  if (turnover > REGISTRY.turnover && share(REGISTRY.sharePercent)) return "over";
  return turnover * 100n >= REGISTRY.turnover * 80n && share(40n) ? "near" : "ok";
}

// DECISIONS D-010: oldest unpaid item first; what is left over becomes customer credit. `items`
// must be ordered by due date, then seq; `paid` is the net (non-reversed) amount already allocated.
export function allocate(items: { id: string; amount: bigint; paid: bigint }[], amount: bigint) {
  let left = amount;
  const allocations: { itemId: string; amount: bigint }[] = [];
  for (const item of items) {
    if (left === 0n) break;
    const open = item.amount - item.paid;
    if (open <= 0n) continue;
    const part = open < left ? open : left;
    allocations.push({ itemId: item.id, amount: part });
    left -= part;
  }
  return { allocations, leftover: left };
}

export type ItemStatus = "paid" | "partially_paid" | "overdue" | "due" | "upcoming";

// Derived status of a schedule item on business date `today` (DATA_MODEL "Derived values").
export function itemStatus(item: { dueDate: string; amount: bigint; paid: bigint }, today: string): ItemStatus {
  if (item.paid >= item.amount) return "paid";
  if (item.dueDate < today) return "overdue";
  if (item.paid > 0n) return "partially_paid";
  return item.dueDate === today ? "due" : "upcoming";
}
