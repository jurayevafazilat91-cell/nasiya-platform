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

export function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
  return letters || "?";
}

// Lays payments out as the bars of a calendar that begins on `from`; positions are days from it. A
// bar runs from `lead` days before the due day to that day and, while the debt is late, on to today.
// Bars that do not meet share a lane; debts are placed first, so paid ones only fill the gaps.
export function calendarLanes<T extends { dueDate: string; days: number; paid: boolean }>(items: T[], from: string, lead: number) {
  const lanes: (T & { start: number; due: number; end: number })[][] = [];
  for (const item of [...items.filter((i) => !i.paid), ...items.filter((i) => i.paid)]) {
    const due = daysBetween(from, item.dueDate);
    const bar = { ...item, start: Math.max(0, due - lead), due, end: item.paid ? due : due + Math.max(0, item.days) };
    const lane = lanes.find((l) => l.every((b) => b.end < bar.start || b.start > bar.end));
    if (lane) lane.push(bar);
    else lanes.push([bar]);
  }
  return lanes;
}
