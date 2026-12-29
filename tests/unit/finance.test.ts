import { describe, expect, it, vi } from "vitest";
import { addDays, addMonthsClamped, businessDate, dayRange, daysBetween, formatDate, formatDateTime, formatNamed, formatRange, isIsoDate, quarterStart } from "@/lib/dates";
import { codeOf, isValidImei, withCheckDigit } from "@/lib/imei";
import { allocate, buildSchedule, computeAgreement, DEFAULT_PQ294, itemStatus, pq294Warnings, registryNotice, TermsError } from "@/lib/installments";
import { formatUzs, parseUzs, percent, share, sum } from "@/lib/money";

describe("money", () => {
  it("groups digits with no-break spaces and parses them back", () => {
    expect(formatUzs(1250000n)).toBe("1\u00a0250\u00a0000");
    expect(formatUzs("-5000")).toBe("−5\u00a0000");
    expect(formatUzs(0)).toBe("0");
    expect(parseUzs("1 250 000")).toBe(1250000n);
    expect(parseUzs(formatUzs(987654321n))).toBe(987654321n);
  });

  it("rejects decimals, signs and absurd lengths", () => {
    for (const bad of ["12.5", "-1", "1e6", "", "abc", "1234567890123456"]) expect(parseUzs(bad)).toBeNull();
  });

  it("computes percentages without floating point", () => {
    expect(percent(1n, 8n)).toBe("12.5");
    expect(percent(1n, 3n)).toBe("33.3");
    expect(percent(5n, 0n)).toBe("0");
  });

  it("rounds a share to the nearest tenth, also below zero", () => {
    expect(share(1_800_000n, 12_250_000n)).toBe("14.7");
    expect(share(550_000n, 11_522_000n)).toBe("4.8");
    expect(share(1n, 1n)).toBe("100");
    expect(share(1n, 20_000n)).toBe("0");
    expect(share(-1n, 8n)).toBe("−12.5");
    expect(share(-1n, 20_000n)).toBe("0");
    expect(share(5n, 0n)).toBe("0");
    expect(percent(2n, 1n)).toBe("200");
  });
});

describe("dates", () => {
  it("writes a range as short as it can be", () => {
    expect(formatRange("2026-11-28", "2026-12-27")).toBe("28.11 – 27.12.2026");
    expect(formatRange("2025-12-28", "2026-01-03")).toBe("28.12.2025 – 03.01.2026");
    expect(formatRange("2026-12-27", "2026-12-27")).toBe("27.12.2026");
  });

  it("uses the Tashkent business day, not UTC", () => {
    expect(businessDate(new Date("2026-12-21T19:30:00Z"))).toBe("2026-12-22");
    expect(businessDate(new Date("2026-12-21T18:59:00Z"))).toBe("2026-12-21");
  });

  it("clamps month ends and anchors on the first day (TEST_PLAN edge cases)", () => {
    expect([1, 2, 3].map((m) => addMonthsClamped("2027-01-31", m))).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(addMonthsClamped("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsClamped("2028-02-29", 1)).toBe("2028-03-29");
    expect(addMonthsClamped("2028-02-29", 12)).toBe("2029-02-28");
    expect(addMonthsClamped("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("names days and months in Uzbek without the runtime's locale data, which Cloudflare lacks", () => {
    const intl = vi.spyOn(Intl, "DateTimeFormat");
    expect(formatNamed("2026-12-30", "full", "uz")).toBe("chorshanba, 30-dekabr, 2026");
    expect(formatNamed("2027-05-01", "full", "uz")).toBe("shanba, 1-may, 2027");
    expect(Array.from({ length: 12 }, (_, i) => formatNamed(addMonthsClamped("2026-01-31", i), "month", "uz")).join(" ")).toBe("yanvar fevral mart aprel may iyun iyul avgust sentabr oktabr noyabr dekabr");
    const week = Array.from({ length: 7 }, (_, i) => addDays("2026-12-28", i)); // from a Monday
    expect(week.map((d) => formatNamed(d, "weekday", "uz")).join(" ")).toBe("dushanba seshanba chorshanba payshanba juma shanba yakshanba");
    expect(week.map((d) => formatNamed(d, "short", "uz")).join(" ")).toBe("du se ch pa ju sh ya");
    expect(intl).not.toHaveBeenCalled();
    intl.mockRestore();

    expect(formatNamed("2026-12-30", "full", "ru")).toBe("среда, 30 декабря 2026 г.");
    expect(formatNamed("2026-12-30", "month", "ru")).toBe("декабрь");
    expect(formatNamed("2026-12-30", "weekday", "ru")).toBe("среда");
    expect(week.map((d) => formatNamed(d, "short", "ru")).join(" ")).toBe("пн вт ср чт пт сб вс");
  });

  it("does day arithmetic and formatting", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-12-01", "2026-12-21")).toBe(20);
    expect(formatDate("2026-02-03")).toBe("03.02.2026");
    expect(formatDateTime(new Date("2026-12-21T09:05:00Z"))).toBe("21.12.2026 14:05");
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2028-02-29")).toBe(true);
    for (const wrong of ["2026-13-01", "2026-01-32", "9999-12-31", "2026-1-1", ""]) expect(isIsoDate(wrong), wrong).toBe(false);
    const { start, end } = dayRange("2026-12-21", "2026-12-21");
    expect(start.toISOString()).toBe("2026-12-20T19:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-21T19:00:00.000Z");
  });
});

describe("schedule (FI-1, D-007)", () => {
  it("matches the DATA_MODEL example", () => {
    expect(buildSchedule(10_000_000n, 3, 1000, "2027-01-10").map((i) => i.amount)).toEqual([3_333_000n, 3_333_000n, 3_334_000n]);
  });

  it("falls back to 1 soʻm when the amount is below count × unit, and rejects F < n", () => {
    expect(buildSchedule(2_500n, 3, 1000, "2027-01-10").map((i) => i.amount)).toEqual([833n, 833n, 834n]);
    expect(() => buildSchedule(2n, 3, 1000, "2027-01-10")).toThrow(TermsError);
    expect(() => buildSchedule(100n, 0, 1, "2027-01-10")).toThrow(TermsError);
    expect(() => buildSchedule(100n, 61, 1, "2027-01-10")).toThrow(TermsError);
  });

  it("always sums to the financed amount, with the last item absorbing the remainder", () => {
    let seed = 42;
    const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
    const units = [1, 100, 500, 1000, 5000, 10000];
    for (let i = 0; i < 2000; i++) {
      const count = 1 + rand(60);
      const financed = BigInt(count) + BigInt(rand(2_000_000_000));
      const unit = units[rand(units.length)];
      const items = buildSchedule(financed, count, unit, "2027-01-31");
      expect(sum(items.map((x) => x.amount))).toBe(financed);
      expect(items).toHaveLength(count);
      for (const x of items) expect(x.amount).toBeGreaterThan(0n);
      for (const x of items.slice(0, -1)) expect(x.amount).toBeLessThanOrEqual(items.at(-1)!.amount);
    }
  });
});

describe("agreement terms (FI-2, F-2)", () => {
  const base = { cashPrice: 12_000_000n, markup: 2_400_000n, count: 12, firstDue: "2027-01-31", unit: 1000, startDate: "2026-12-21" };

  it("zero down payment: everything is financed", () => {
    const a = computeAgreement({ ...base, downPayment: 0n });
    expect(a.total).toBe(14_400_000n);
    expect(a.financed).toBe(a.total);
    expect(a.items[0].seq).toBe(1);
    expect(sum(a.items.map((i) => i.amount))).toBe(a.total);
  });

  it("a down payment is item 0, due on the sale date", () => {
    const a = computeAgreement({ ...base, downPayment: 2_000_000n });
    expect(a.items[0]).toEqual({ seq: 0, dueDate: "2026-12-21", amount: 2_000_000n });
    expect(a.financed + 2_000_000n).toBe(a.total);
    expect(sum(a.items.filter((i) => i.seq > 0).map((i) => i.amount))).toBe(a.financed);
    expect(a.overpaymentPercent).toBe("20");
  });

  it("full down payment is not an agreement; a down payment above the total is refused", () => {
    expect(() => computeAgreement({ ...base, downPayment: 14_400_000n })).toThrow(expect.objectContaining({ code: "nothingFinanced" }));
    expect(() => computeAgreement({ ...base, downPayment: 14_400_001n })).toThrow(expect.objectContaining({ code: "downPaymentRange" }));
    expect(() => computeAgreement({ ...base, markup: -1n, downPayment: 0n })).toThrow(TermsError);
  });

  it("one installment", () => {
    const a = computeAgreement({ ...base, count: 1, downPayment: 400_000n });
    expect(a.items.map((i) => [i.seq, i.amount])).toEqual([
      [0, 400_000n],
      [1, 14_000_000n],
    ]);
  });
});

describe("PQ-294 warnings (F-4)", () => {
  const t = { cashPrice: 10_000_000n, markup: 0n, downPayment: 0n, count: 12 };
  it("warns above 12 months, not at 12", () => {
    expect(pq294Warnings(t, DEFAULT_PQ294)).toEqual([]);
    expect(pq294Warnings({ ...t, count: 13 }, DEFAULT_PQ294)).toEqual(["term"]);
  });

  it("warns above 250 BHM only when BHM is configured", () => {
    const big = { ...t, cashPrice: 110_000_001n };
    expect(pq294Warnings(big, DEFAULT_PQ294)).toEqual([]);
    expect(pq294Warnings(big, { ...DEFAULT_PQ294, bhm: 440_000n })).toEqual(["priceCap"]);
    expect(pq294Warnings({ ...t, cashPrice: 110_000_000n }, { ...DEFAULT_PQ294, bhm: 440_000n })).toEqual([]);
  });

  it("warns when the annualized markup is above the threshold", () => {
    // 5 000 000 over 12 months on 10 000 000 = 50 % a year: at the threshold, not above it.
    expect(pq294Warnings({ ...t, markup: 5_000_000n }, DEFAULT_PQ294)).toEqual([]);
    expect(pq294Warnings({ ...t, markup: 5_000_001n }, DEFAULT_PQ294)).toEqual(["markupCap"]);
    // 6 months: 2 500 001 is just above 50 % annualized.
    expect(pq294Warnings({ ...t, count: 6, markup: 2_500_001n }, DEFAULT_PQ294)).toEqual(["markupCap"]);
    // Markup with nothing financed from the cash price is always flagged.
    expect(pq294Warnings({ ...t, markup: 1n, downPayment: 10_000_000n }, DEFAULT_PQ294)).toEqual(["markupCap"]);
  });
});

describe("PQ-294 registry thresholds (J-4)", () => {
  const mln = (n: number) => BigInt(n) * 1_000_000n;

  it("asks for more than 500 mln and at least half in instalments", () => {
    expect(registryNotice(mln(500) + 1n, mln(250) + 1n)).toBe("over");
    expect(registryNotice(mln(600), mln(300))).toBe("over"); // exactly half is enough
    expect(registryNotice(mln(500), mln(500))).toBe("near"); // exactly 500 mln is not above
    expect(registryNotice(mln(600), mln(300) - 1n)).toBe("near");
  });

  it("warns early only when both figures are close", () => {
    expect(registryNotice(mln(400), mln(160))).toBe("near");
    expect(registryNotice(mln(400) - 1n, mln(400) - 1n)).toBe("ok");
    expect(registryNotice(mln(5_000), mln(2_000) - 1n)).toBe("ok");
    expect(registryNotice(0n, 0n)).toBe("ok");
    expect(registryNotice(-mln(1), 0n)).toBe("ok"); // more came back than was sold
  });

  it("knows where a quarter starts", () => {
    expect(["2026-12-31", "2027-01-01", "2026-05-15", "2026-09-30"].map(quarterStart)).toEqual(["2026-10-01", "2027-01-01", "2026-04-01", "2026-07-01"]);
  });
});

describe("allocation and item status (FI-3, FI-4, FI-6)", () => {
  const items = [
    { id: "a", amount: 100n, paid: 100n },
    { id: "b", amount: 100n, paid: 30n },
    { id: "c", amount: 100n, paid: 0n },
  ];

  it("pays the oldest open item first and never allocates more than received", () => {
    const r = allocate(items, 120n);
    expect(r.allocations).toEqual([
      { itemId: "b", amount: 70n },
      { itemId: "c", amount: 50n },
    ]);
    expect(r.leftover).toBe(0n);
    expect(sum(r.allocations.map((a) => a.amount))).toBeLessThanOrEqual(120n);
  });

  it("keeps an overpayment as leftover (credit)", () => {
    const r = allocate(items, 500n);
    expect(sum(r.allocations.map((a) => a.amount))).toBe(170n);
    expect(r.leftover).toBe(330n);
  });

  it("derives status from net paid and the business date", () => {
    const today = "2027-02-10";
    expect(itemStatus({ dueDate: "2027-01-10", amount: 100n, paid: 100n }, today)).toBe("paid");
    expect(itemStatus({ dueDate: "2027-01-10", amount: 100n, paid: 99n }, today)).toBe("overdue");
    expect(itemStatus({ dueDate: "2027-03-10", amount: 100n, paid: 1n }, today)).toBe("partially_paid");
    expect(itemStatus({ dueDate: today, amount: 100n, paid: 0n }, today)).toBe("due");
    expect(itemStatus({ dueDate: "2027-03-10", amount: 100n, paid: 0n }, today)).toBe("upcoming");
  });
});

describe("IMEI", () => {
  it("is read from a barcode", () => {
    expect(codeOf("490154203237518")).toBe("490154203237518");
    expect(codeOf("IMEI1: 490154203237518")).toBe("490154203237518");
    expect(codeOf(" SN-A1B2C3D4 ")).toBe("SN-A1B2C3D4");
    expect(codeOf("https://example.test/490154")).toBeUndefined();
    expect(codeOf("12")).toBeUndefined();
  });
  it("checks the Luhn digit", () => {
    expect(isValidImei("490154203237518")).toBe(true);
    expect(isValidImei("490154203237519")).toBe(false);
    expect(isValidImei("49015420323751")).toBe(false);
    expect(withCheckDigit("49015420323751")).toBe("490154203237518");
    for (let i = 0; i < 50; i++) expect(isValidImei(withCheckDigit(String(35000000000000 + i * 7919)))).toBe(true);
  });
});
