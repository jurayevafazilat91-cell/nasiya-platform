// Small pure helpers for the store overview (docs/archive/superpowers/specs/2026-12-21-integrate-redesign-design.md).

// Session cookie of the dashboard's entrance. Kept here because a server component that imports a
// constant from a "use client" file gets a reference, not the value.
export const VISIT_COOKIE = "dashboard-seen";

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
