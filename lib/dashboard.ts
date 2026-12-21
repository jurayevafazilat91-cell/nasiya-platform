// Small pure helpers for the store overview (docs/superpowers/specs/2026-12-21-integrate-redesign-design.md).

export type Greeting = "morning" | "afternoon" | "evening" | "night";

// The server runs in UTC; stores are in Uzbekistan.
export function greetingKey(date: Date, timeZone = "Asia/Tashkent"): Greeting {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(date));
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}

// The `top` roles by member count, each with its rounded share of all role holders.
export function roleShares(roles: { label: string; members: number }[], top = 3) {
  const total = roles.reduce((sum, r) => sum + r.members, 0);
  if (total === 0) return [];
  return roles
    .filter((r) => r.members > 0)
    .sort((a, b) => b.members - a.members)
    .slice(0, top)
    .map((r) => ({ label: r.label, members: r.members, percent: Math.round((r.members / total) * 100) }));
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
