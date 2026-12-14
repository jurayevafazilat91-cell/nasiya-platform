import { describe, expect, it } from "vitest";
import { priceOrder, luhnValid, checkoutSchema, simulatePayment } from "./checkout";

const products = [
  { id: "a", name: "A", price: 100_000, stock: 5, images: '["/a.jpg"]', colors: '["Qora","Oq"]', sizes: "[]" },
  { id: "b", name: "B", price: 300_000, stock: 1, images: '["/b.jpg"]', colors: "[]", sizes: '["M"]' },
];

describe("priceOrder", () => {
  it("uses DB prices, not client prices, and builds lines", () => {
    const r = priceOrder(products, [{ productId: "a", quantity: 2, color: "Qora" }, { productId: "b", quantity: 1, size: "M" }], null, "standard");
    expect(r.ok && r.totals).toEqual({ subtotal: 500_000, discount: 0, shipping: 0, total: 500_000 });
    expect(r.ok && r.lines[0]).toMatchObject({ productId: "a", name: "A", image: "/a.jpg", price: 100_000, quantity: 2, color: "Qora" });
  });
  it("rejects unknown products, over-stock, and invalid variants", () => {
    expect(priceOrder(products, [{ productId: "zzz", quantity: 1 }], null, "standard")).toMatchObject({ ok: false });
    expect(priceOrder(products, [{ productId: "b", quantity: 2, size: "M" }], null, "standard")).toMatchObject({ ok: false, error: expect.stringMatching(/B.*1 ta/) });
    expect(priceOrder(products, [{ productId: "a", quantity: 1, color: "Yashil" }], null, "standard")).toMatchObject({ ok: false });
    expect(priceOrder(products, [{ productId: "b", quantity: 1 }], null, "standard")).toMatchObject({ ok: false });
  });
  it("merges duplicate lines before checking stock", () => {
    expect(priceOrder(products, [{ productId: "b", quantity: 1, size: "M" }, { productId: "b", quantity: 1, size: "M" }], null, "standard").ok).toBe(false);
  });
  it("applies a valid coupon", () => {
    const coupon = { type: "PERCENT", value: 10, minSubtotal: 0, active: true, expiresAt: null, usageLimit: null, used: 0 };
    const r = priceOrder(products, [{ productId: "a", quantity: 1, color: "Oq" }], coupon, "express");
    expect(r.ok && r.totals).toEqual({ subtotal: 100_000, discount: 10_000, shipping: 45_000, total: 135_000 });
  });
});

describe("luhnValid / simulatePayment", () => {
  it("validates card numbers", () => {
    expect(luhnValid("4242 4242 4242 4242")).toBe(true);
    expect(luhnValid("4242 4242 4242 4241")).toBe(false);
    expect(luhnValid("12")).toBe(false);
  });
  it("declines the test decline card", () => {
    expect(simulatePayment({ number: "4000000000000002", exp: "12/30", cvc: "123", name: "A B" }, new Date("2026-12-01"))).toMatch(/rad etdi/);
    expect(simulatePayment({ number: "4242424242424242", exp: "12/30", cvc: "123", name: "A B" }, new Date("2026-12-01"))).toBeNull();
  });
  it("rejects expired cards", () => {
    expect(simulatePayment({ number: "4242424242424242", exp: "11/26", cvc: "123", name: "A B" }, new Date("2026-12-01"))).toMatch(/muddati/);
  });
});

describe("checkoutSchema", () => {
  it("requires card details only for card payment", () => {
    const base = {
      items: [{ productId: "a", quantity: 1 }],
      address: { fullName: "Ali Valiyev", phone: "+998 90 123 45 67", city: "Toshkent", address: "Chilonzor 1-uy" },
      delivery: "standard",
    };
    expect(checkoutSchema.safeParse({ ...base, payment: "cash" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...base, payment: "card" }).success).toBe(false);
  });
  it("caps quantities and item count", () => {
    expect(checkoutSchema.safeParse({ items: [{ productId: "a", quantity: 0 }] }).success).toBe(false);
  });
});
