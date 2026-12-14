import { describe, expect, it } from "vitest";
import { computeTotals, couponError, FREE_SHIPPING_FROM, SHIPPING } from "./pricing";

const now = new Date("2026-12-14T10:00:00Z");
const percent10 = { type: "PERCENT", value: 10, minSubtotal: 0, active: true, expiresAt: null, usageLimit: null, used: 0 };
const fixed50k = { type: "FIXED", value: 50_000, minSubtotal: 300_000, active: true, expiresAt: null, usageLimit: null, used: 0 };

describe("computeTotals", () => {
  it("charges standard shipping below the free threshold", () => {
    expect(computeTotals(200_000, null, "standard")).toEqual({ subtotal: 200_000, discount: 0, shipping: SHIPPING.standard, total: 200_000 + SHIPPING.standard });
  });
  it("ships standard for free at the threshold", () => {
    expect(computeTotals(FREE_SHIPPING_FROM, null, "standard").shipping).toBe(0);
  });
  it("always charges express", () => {
    expect(computeTotals(2_000_000, null, "express").shipping).toBe(SHIPPING.express);
  });
  it("applies a percent coupon, rounded down", () => {
    const t = computeTotals(999_999, percent10, "standard");
    expect(t.discount).toBe(99_999);
    expect(t.total).toBe(999_999 - 99_999);
  });
  it("free shipping threshold uses the discounted amount", () => {
    expect(computeTotals(540_000, percent10, "standard").shipping).toBe(SHIPPING.standard);
  });
  it("never discounts more than the subtotal", () => {
    expect(computeTotals(30_000, { ...fixed50k, minSubtotal: 0 }, "standard").discount).toBe(30_000);
  });
  it("ignores an invalid coupon", () => {
    expect(computeTotals(100_000, fixed50k, "standard").discount).toBe(0);
  });
});

describe("couponError", () => {
  it("accepts a valid coupon", () => {
    expect(couponError(percent10, 100_000, now)).toBeNull();
  });
  it("rejects missing, inactive, expired, exhausted and below-minimum coupons", () => {
    expect(couponError(null, 100_000, now)).toMatch(/topilmadi/);
    expect(couponError({ ...percent10, active: false }, 100_000, now)).toMatch(/faol emas/);
    expect(couponError({ ...percent10, expiresAt: new Date("2026-01-01") }, 100_000, now)).toMatch(/muddati/);
    expect(couponError({ ...percent10, usageLimit: 5, used: 5 }, 100_000, now)).toMatch(/limiti/);
    expect(couponError(fixed50k, 100_000, now)).toMatch(/300 000/);
  });
});
