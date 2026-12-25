import { describe, expect, it } from "vitest";
import { niceMax } from "@/components/charts";
import { calendarLanes, dayChange, greetingKey, initials } from "@/lib/dashboard";
import { daysBetween } from "@/lib/dates";

describe("greetingKey", () => {
  it("uses Tashkent time, not the server's", () => {
    expect(greetingKey(new Date("2026-12-21T03:00:00Z"))).toBe("morning"); // 08:00 in Tashkent
    expect(greetingKey(new Date("2026-12-21T08:00:00Z"))).toBe("afternoon"); // 13:00
    expect(greetingKey(new Date("2026-12-21T13:00:00Z"))).toBe("evening"); // 18:00
    expect(greetingKey(new Date("2026-12-21T20:00:00Z"))).toBe("night"); // 01:00
  });
});

describe("dayChange", () => {
  it("compares with the day before to one decimal", () => {
    expect(dayChange(1000n, 1028n)).toBe(2.8);
    expect(dayChange(3n, 0n)).toBe(-100);
    expect(dayChange(0n, 500n)).toBeNull();
  });
});

describe("niceMax", () => {
  it.each([
    [0, 5],
    [5, 5],
    [6, 10],
    [22, 25],
    [38, 50],
    [50, 50],
    [3_000_000, 5_000_000],
    [5_100_000, 10_000_000],
  ])("rounds the axis for %i up to %i", (value, max) => {
    expect(niceMax(value)).toBe(max);
  });
});

describe("initials", () => {
  it("takes the first letters of the first two words", () => {
    expect(initials("ali valiyev")).toBe("AV");
    expect(initials("Шерзод")).toBe("Ш");
    expect(initials("  ")).toBe("?");
  });
});

describe("calendarLanes", () => {
  const from = "2026-12-01";
  const today = "2026-12-10";
  const item = (name: string, dueDate: string, paid = false) => ({ name, dueDate, paid, days: daysBetween(dueDate, today) });
  const lanes = (...items: ReturnType<typeof item>[]) => calendarLanes(items, from, 3).map((lane) => lane.map((b) => [b.name, b.start, b.end]));

  it("runs from three days before the due day to that day, and on to today while late", () => {
    expect(lanes(item("late", "2026-12-06"))).toEqual([[["late", 2, 9]]]);
    expect(lanes(item("today", today))).toEqual([[["today", 6, 9]]]);
    expect(lanes(item("next", "2026-12-20"))).toEqual([[["next", 16, 19]]]);
    expect(lanes(item("paid", "2026-12-06", true))).toEqual([[["paid", 2, 5]]]);
  });

  it("starts at the first day when the debt is older than the calendar", () => {
    expect(lanes(item("old", "2026-09-01"))).toEqual([[["old", 0, 9]]]);
    expect(lanes(item("edge", "2026-12-02", true))).toEqual([[["edge", 0, 1]]]);
  });

  it("shares a lane when bars do not meet, and gives debts the first lanes", () => {
    // "a" ends on day 9, "b" starts on day 10: neighbours. "c" starts on day 9: a lane of its own.
    expect(lanes(item("p", "2026-12-05", true), item("a", "2026-12-06"), item("c", "2026-12-13"), item("b", "2026-12-14"))).toEqual([
      [["a", 2, 9], ["b", 10, 13]],
      [["c", 9, 12], ["p", 1, 4]],
    ]);
  });
});
