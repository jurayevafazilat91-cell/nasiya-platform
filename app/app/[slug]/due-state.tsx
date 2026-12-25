"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { type calendarRows, type DueState, initials } from "@/lib/dashboard";
import { addDays, daysBetween, formatDate } from "@/lib/dates";
import type { DueAgreement } from "@/server/services/reports";

// What the calendar, the list and the details of "who has to pay" share.

export type Row = ReturnType<typeof calendarRows<DueAgreement & { phoneText: string }>>[number];
export type Bar = Row["bars"][number];
export type Picked = { id: string; seq: number };

// One colour per state in every view, from the owner's pictures (globals.css @theme).
export const STATE: Record<DueState, { fill: string; dot: string; line: string; sum: string; badge: string }> = {
  overdue: { fill: "bg-late text-white", dot: "bg-late", line: "border-late/45", sum: "text-[#ffb3ad]", badge: "border-late/45 bg-late/20 text-[#ffc9c4]" },
  due: { fill: "bg-today text-[#2b1a04]", dot: "bg-today", line: "border-today/45", sum: "text-today", badge: "border-today/35 bg-today/15 text-[#ffd49b]" },
  upcoming: { fill: "bg-ahead text-white", dot: "bg-ahead", line: "border-ahead/50", sum: "text-brand-200", badge: "border-ahead/55 bg-ahead/25 text-[#d6ccff]" },
  paid: { fill: "bg-[#2c2b34] text-soft ring-1 ring-inset ring-up/30", dot: "bg-up", line: "border-line", sum: "text-up", badge: "border-up/30 bg-up/15 text-[#7fe3bd]" },
};

// "17 kun kech", "Bugun", "ertaga", "3 kun qoldi", "Toʻlandi: 18.12".
export function useStateLabel(today: string) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  return ({ state, dueDate, paidOn }: Bar) => {
    if (paidOn) return t("paidOn", { date: formatDate(paidOn).slice(0, 5) });
    if (state === "due") return status("due");
    if (state === "overdue") return t("late", { days: daysBetween(dueDate, today) });
    return dueDate === addDays(today, 1) ? t("tomorrow") : t("inDays", { days: daysBetween(today, dueDate) });
  };
}

export function StateBadge({ state, className = "inline-block", children }: { state: DueState; className?: string; children: string }) {
  return <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap first-letter:uppercase ${STATE[state].badge} ${className}`}>{children}</span>;
}

// The customer's initials in the colour of the state; a tick once they have paid.
export function Mark({ name, state, className }: { name: string; state: DueState; className: string }) {
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-semibold ${state === "paid" ? "bg-up/15 text-up" : STATE[state].fill} ${className}`}>
      {state === "paid" ? <Check className="size-[45%]" strokeWidth={2.5} /> : initials(name)}
    </span>
  );
}
