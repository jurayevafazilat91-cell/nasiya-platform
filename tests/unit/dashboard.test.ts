import { describe, expect, it } from "vitest";
import { niceMax } from "@/components/charts";
import { agingOf, calendarRows, capitalize, dayChange, greetingKey, initials } from "@/lib/dashboard";
import { reminderText } from "@/lib/reminder";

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

describe("agingOf", () => {
  it("changes the group after a week and after thirty days", () => {
    expect([1, 7, 8, 30, 31, 400].map(agingOf)).toEqual(["d1_7", "d1_7", "d8_30", "d8_30", "d31", "d31"]);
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

describe("capitalize", () => {
  it("raises the first letter only and survives an empty name", () => {
    expect(["abdulla", "шерзод", "McAli", ""].map(capitalize)).toEqual(["Abdulla", "Шерзод", "McAli", ""]);
  });
});

describe("initials", () => {
  it("takes the first letters of the first two words", () => {
    expect(initials("ali valiyev")).toBe("AV");
    expect(initials("Шерзод")).toBe("Ш");
    expect(initials("  ")).toBe("?");
  });
});

describe("calendarRows", () => {
  const today = "2026-12-26";
  const home = "2026-12-16"; // ten days before today, as the calendar opens
  const due = (dueDate: string) => ({ dueDate, paidOn: null });
  const paid = (paidOn: string) => ({ dueDate: "2026-12-01", paidOn });
  type Payment = { dueDate: string; paidOn: string | null };
  const rows = (agreements: Record<string, Payment[]>, first = home) =>
    calendarRows(Object.entries(agreements).map(([id, payments]) => ({ id, payments })), first, today).map((r) => [r.id, r.main.state, ...r.bars.map((b) => [b.start, b.end])]);

  it("runs from the due day to today while late, from today to the due day before it, and marks the day of a payment", () => {
    expect(rows({ late: [due("2026-12-21")] })).toEqual([["late", "overdue", [5, 10]]]);
    expect(rows({ old: [due("2026-10-01")] })).toEqual([["old", "overdue", [0, 10]]]);
    expect(rows({ today: [due(today)] })).toEqual([["today", "due", [10, 10]]]);
    expect(rows({ next: [due("2026-12-29")] })).toEqual([["next", "upcoming", [10, 13]]]);
    expect(rows({ paid: [paid("2026-12-18")] })).toEqual([["paid", "paid", [2, 2]]]);
  });

  it("shows only what falls into its fifteen days", () => {
    expect(rows({ last: [due("2026-12-30")], after: [due("2026-12-31")], before: [paid("2026-12-15")] })).toEqual([["last", "upcoming", [10, 14]]]);
    // Another month: four days up to the due day, and nothing of a debt that ends today.
    expect(rows({ a: [due("2026-12-20"), due("2027-01-09")], b: [due("2027-01-02")] }, "2027-01-01")).toEqual([
      ["b", "upcoming", [0, 1]],
      ["a", "upcoming", [4, 8]],
    ]);
  });

  it("keeps the payments of an agreement in one row without overlaps; the most urgent one names it", () => {
    expect(rows({ a: [paid("2026-12-16"), due(today)] })).toEqual([["a", "due", [10, 10], [0, 0]]]);
    expect(rows({ a: [due("2026-12-21"), due("2026-12-28")] })).toEqual([["a", "overdue", [5, 10], [11, 12]]]);
    expect(rows({ a: [paid("2026-12-23"), due("2026-12-21")] })).toEqual([["a", "overdue", [5, 10]]]);
    expect(rows({ a: [paid("2026-12-17"), paid("2026-12-20")] })).toEqual([["a", "paid", [4, 4], [1, 1]]]);
  });

  it("puts the longest overdue first, then today, the coming ones and the latest paid", () => {
    const all = { p1: [paid("2026-12-17")], p2: [paid("2026-12-20")], n: [due("2026-12-27")], t: [due(today)], l1: [due("2026-12-24")], l2: [due("2026-12-10")] };
    expect(rows(all).map((r) => r[0])).toEqual(["l2", "l1", "t", "n", "p2", "p1"]);
  });
});

describe("reminderText", () => {
  const text = (days: number, card = "") => reminderText(days, { amount: "260000", dueDate: "2026-12-09", number: "19", store: "Test Store" }, card).replaceAll("\u00a0", " ");
  it("says when the payment is due, or that it is late", () => {
    expect(text(17)).toBe("09.12.2026 dagi 260 000 soʻm toʻlov kechikmoqda. Iltimos, toʻlovni amalga oshiring. Shartnoma №19. Test Store");
    expect(text(0)).toBe("Eslatma: bugun 260 000 soʻm toʻlov muddati. Shartnoma №19. Test Store");
    expect(text(-1)).toBe("Eslatma: ertaga (09.12.2026) 260 000 soʻm toʻlov muddati. Shartnoma №19. Test Store");
    expect(text(-3)).toBe("Eslatma: 09.12.2026 kuni 260 000 soʻm toʻlov muddati. Shartnoma №19. Test Store");
  });
  it("says where to pay when the store has a card", () => {
    expect(text(0, "8600060921090842")).toMatch(/Test Store\nToʻlov kartasi: 8600 0609 2109 0842$/);
  });
});
