import { describe, expect, it } from "vitest";
import { productFormSchema, couponFormSchema, canTransition, slugify, dailyRevenue } from "./admin";

const base = {
  name: "Yangi choynak", brand: "Rishton", categoryId: "c1", description: "Qo'lda yasalgan sopol choynak.",
  price: "150000", oldPrice: "", stock: "10",
  images: "https://images.unsplash.com/photo-1?w=1\nhttps://images.unsplash.com/photo-2",
  colors: "Ko'k, Oq", sizes: "", specs: "Hajmi: 1 L\nMaterial: sopol", featured: "on",
};

describe("productFormSchema", () => {
  it("parses list fields and numbers", () => {
    const r = productFormSchema.parse(base);
    expect(r).toMatchObject({ price: 150000, oldPrice: null, stock: 10, featured: true, colors: ["Ko'k", "Oq"], sizes: [] });
    expect(r.images).toHaveLength(2);
    expect(r.specs).toEqual({ Hajmi: "1 L", Material: "sopol" });
  });
  it("rejects images from other hosts and old price below price", () => {
    expect(productFormSchema.safeParse({ ...base, images: "https://evil.example/x.jpg" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...base, oldPrice: "100000" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...base, images: "" }).success).toBe(false);
  });
});

describe("couponFormSchema", () => {
  it("uppercases code and caps percent at 90", () => {
    expect(couponFormSchema.parse({ code: "yoz25", type: "PERCENT", value: "25", minSubtotal: "", usageLimit: "", expiresAt: "" }))
      .toMatchObject({ code: "YOZ25", value: 25, minSubtotal: 0, usageLimit: null, expiresAt: null });
    expect(couponFormSchema.safeParse({ code: "X1", type: "PERCENT", value: "95" }).success).toBe(false);
  });
});

describe("canTransition", () => {
  it("allows forward moves and cancel, never reopening", () => {
    expect(canTransition("PAID", "SHIPPED")).toBe(true);
    expect(canTransition("SHIPPED", "DELIVERED")).toBe(true);
    expect(canTransition("PENDING", "CANCELLED")).toBe(true);
    expect(canTransition("CANCELLED", "PAID")).toBe(false);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
    expect(canTransition("DELIVERED", "SHIPPED")).toBe(false);
  });
});

describe("slugify / dailyRevenue", () => {
  it("slugifies Uzbek names", () => {
    expect(slugify("O'zbek Choynagi №1")).toBe("ozbek-choynagi-1");
  });
  it("buckets revenue by day, oldest first, zero-filled, skipping cancelled", () => {
    const now = new Date("2026-12-14T12:00:00");
    const days = dailyRevenue(
      [
        { createdAt: new Date("2026-12-14T09:00:00"), total: 100, status: "PAID" },
        { createdAt: new Date("2026-12-14T10:00:00"), total: 50, status: "CANCELLED" },
        { createdAt: new Date("2026-12-12T10:00:00"), total: 30, status: "DELIVERED" },
      ],
      3,
      now,
    );
    expect(days.map((d) => d.total)).toEqual([30, 0, 100]);
  });
});
