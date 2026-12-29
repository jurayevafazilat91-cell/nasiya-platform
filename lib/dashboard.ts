import { daysBetween } from "@/lib/dates";

// Small pure helpers for the store overview (docs/archive/superpowers/specs/2026-12-21-integrate-redesign-design.md).

// Session cookie of the dashboard's entrance. Kept here because a server component that imports a
// constant from a "use client" file gets a reference, not the value.
export const VISIT_COOKIE = "dashboard-seen";

// How the seller last looked at "who has to pay".
export const DUE_VIEW_COOKIE = "due-view";
export type DueView = "calendar" | "list";

export type Greeting = "morning" | "afternoon" | "evening" | "night";

// The server runs in UTC; stores are in Uzbekistan.
export function greetingKey(date: Date, timeZone = "Asia/Tashkent"): Greeting {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(date));
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}

// Percent change against the day before, to one decimal; null when there is nothing to compare with.
export function dayChange(before: bigint, now: bigint): number | null {
  return before > 0n ? Number(((now - before) * 1000n) / before) / 10 : null;
}

// How long a debt has been late (PRD J-3), by its oldest unpaid instalment. The sums by age are counted in the
// database with the same limits (reports.ts openDebt).
export const AGING = ["d1_7", "d8_30", "d31"] as const;
export const agingOf = (daysLate: number): (typeof AGING)[number] => (daysLate <= 7 ? "d1_7" : daysLate <= 30 ? "d8_30" : "d31");

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
  return letters || "?";
}

// The payment calendar shows fifteen days, today among them; the list beside it covers the same ones.
export const DUE_BACK = 10;
export const DUE_AHEAD = 4;
export const CALENDAR_DAYS = DUE_BACK + 1 + DUE_AHEAD;

export type DueState = "overdue" | "due" | "upcoming" | "paid";
export const DUE_STATES: DueState[] = ["overdue", "due", "upcoming", "paid"];
type Payment = { dueDate: string; paidOn: string | null };

const stateOf = ({ dueDate, paidOn }: Payment, today: string): DueState => (paidOn ? "paid" : dueDate < today ? "overdue" : dueDate === today ? "due" : "upcoming");

// Lays agreements out as the rows of a calendar that begins on `first`; positions are days from it. A late
// payment is a bar from its due day to today, a coming one from today (at most DUE_AHEAD days) to its due day,
// a paid one marks the day it was paid. An agreement without a bar in these days has no row. `main` is the
// most urgent bar; it gives the row its state and its place.
export function calendarRows<A extends { payments: Payment[] }>(agreements: A[], first: string, today: string) {
  const at = (day: string) => daysBetween(first, day);
  const now = at(today);
  const rows = agreements.flatMap((agreement) => {
    const bars: (A["payments"][number] & { state: DueState; start: number; end: number })[] = [];
    const paid = agreement.payments.filter((p) => p.paidOn).sort((a, b) => (a.paidOn! < b.paidOn! ? 1 : -1));
    for (const p of [...agreement.payments.filter((p) => !p.paidOn), ...paid]) {
      const state = stateOf(p, today);
      const day = at(p.paidOn ?? p.dueDate);
      const from = state === "upcoming" ? Math.max(now, day - DUE_AHEAD, (bars.at(-1)?.end ?? -1) + 1) : day;
      const end = state === "overdue" ? now : day;
      // A coming payment belongs to the days in which it falls due, not to those before them.
      if (end < 0 || (state === "upcoming" ? end : from) >= CALENDAR_DAYS) continue;
      const bar = { ...p, state, start: Math.max(0, from), end: Math.min(CALENDAR_DAYS - 1, end) };
      // Only a payment made while a debt stays open can meet another bar: the debt matters more.
      if (bars.every((b) => b.end < bar.start || b.start > bar.end)) bars.push(bar);
    }
    return bars.length ? [{ ...agreement, bars, main: bars[0] }] : [];
  });
  return rows.sort(({ main: a }, { main: b }) => DUE_STATES.indexOf(a.state) - DUE_STATES.indexOf(b.state) || (a.paidOn ? daysBetween(a.paidOn, b.paidOn!) : daysBetween(b.dueDate, a.dueDate)));
}
