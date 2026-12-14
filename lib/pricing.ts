import { formatSum } from "./money";

export const FREE_SHIPPING_FROM = 500_000;
export const SHIPPING = { standard: 25_000, express: 45_000 } as const;
export type Delivery = keyof typeof SHIPPING;

export type CouponLike = {
  type: string; // PERCENT | FIXED
  value: number;
  minSubtotal: number;
  active: boolean;
  expiresAt: Date | null;
  usageLimit: number | null;
  used: number;
};

export function couponError(c: CouponLike | null, subtotal: number, now = new Date()): string | null {
  if (!c) return "Bunday promokod topilmadi";
  if (!c.active) return "Promokod faol emas";
  if (c.expiresAt && c.expiresAt < now) return "Promokod muddati tugagan";
  if (c.usageLimit !== null && c.used >= c.usageLimit) return "Promokod limiti tugagan";
  if (subtotal < c.minSubtotal) return `Promokod ${formatSum(c.minSubtotal)}dan boshlab ishlaydi`;
  return null;
}

export function computeTotals(subtotal: number, coupon: CouponLike | null, delivery: Delivery, now?: Date) {
  let discount = 0;
  if (coupon && !couponError(coupon, subtotal, now ?? new Date())) {
    discount = coupon.type === "PERCENT" ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
    discount = Math.min(discount, subtotal);
  }
  const shipping = delivery === "express" ? SHIPPING.express : subtotal - discount >= FREE_SHIPPING_FROM ? 0 : SHIPPING.standard;
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}
