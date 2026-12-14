import { describe, expect, it } from "vitest";
import { formatSum, discountPercent } from "./money";

describe("formatSum", () => {
  it("groups thousands with spaces and adds so'm", () => {
    expect(formatSum(1250000)).toBe("1 250 000 so'm");
  });
  it("handles zero", () => {
    expect(formatSum(0)).toBe("0 so'm");
  });
});

describe("discountPercent", () => {
  it("returns rounded percent off", () => {
    expect(discountPercent(750, 1000)).toBe(25);
  });
  it("returns 0 when no old price or old price not higher", () => {
    expect(discountPercent(1000, null)).toBe(0);
    expect(discountPercent(1000, 900)).toBe(0);
  });
});
