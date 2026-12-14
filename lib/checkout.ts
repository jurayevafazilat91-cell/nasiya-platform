import { z } from "zod";
import { addressSchema } from "./validators";
import { computeTotals, type CouponLike, type Delivery } from "./pricing";

const item = z.object({
  productId: z.string().min(1).max(40),
  quantity: z.number().int().min(1).max(99),
  color: z.string().max(40).optional(),
  size: z.string().max(20).optional(),
});

const card = z.object({
  number: z.string().transform((s) => s.replace(/\s/g, "")).pipe(z.string().regex(/^\d{16}$/, "Karta raqami 16 ta raqam")),
  exp: z.string().regex(/^(0[1-9]|1[0-2])\/\d{2}$/, "Muddat: OO/YY"),
  cvc: z.string().regex(/^\d{3}$/, "CVC 3 ta raqam"),
  name: z.string().trim().min(3, "Karta egasining ismi").max(60),
});
export type CardInput = z.input<typeof card>;

export const checkoutSchema = z.discriminatedUnion("payment", [
  z.object({ payment: z.literal("cash") }),
  z.object({ payment: z.literal("card"), card }),
]).and(
  z.object({
    items: z.array(item).min(1).max(50),
    address: addressSchema,
    delivery: z.enum(["standard", "express"]),
    note: z.string().trim().max(300).optional(),
    couponCode: z.string().trim().toUpperCase().max(32).optional(),
    saveAddress: z.boolean().optional(),
    expectedTotal: z.number().int().min(0).optional(), // the total the buyer saw on the Pay button
  }),
);
export type CheckoutInput = z.input<typeof checkoutSchema>;

export function luhnValid(num: string): boolean {
  const d = num.replace(/\D/g, "");
  if (d.length < 12) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

/** Simulated gateway: never stores card data. 4000 0000 0000 0002 is always declined. */
export function simulatePayment(c: { number: string; exp: string; cvc: string; name: string }, now = new Date()): string | null {
  const number = c.number.replace(/\s/g, "");
  if (!luhnValid(number)) return "Karta raqami noto'g'ri";
  const [mm, yy] = c.exp.split("/").map(Number);
  if (new Date(2000 + yy, mm, 1) <= now) return "Karta muddati tugagan";
  if (number === "4000000000000002") return "Bank to'lovni rad etdi. Boshqa karta bilan urinib ko'ring.";
  return null;
}

type DbProduct = { id: string; name: string; price: number; stock: number; images: string; colors: string; sizes: string };
type Item = z.infer<typeof item>;

export type PricedOrder =
  | { ok: true; lines: { productId: string; name: string; image: string; price: number; quantity: number; color?: string; size?: string }[]; totals: ReturnType<typeof computeTotals> }
  | { ok: false; error: string };

/** Prices an order from DB rows only. Pure: the caller loads products/coupon and writes the result. */
export function priceOrder(products: DbProduct[], items: Item[], coupon: CouponLike | null, delivery: Delivery, now?: Date): PricedOrder {
  const byId = new Map(products.map((p) => [p.id, p]));
  const qtyById = new Map<string, number>();
  for (const it of items) qtyById.set(it.productId, (qtyById.get(it.productId) ?? 0) + it.quantity);

  const lines = [];
  for (const it of items) {
    const p = byId.get(it.productId);
    if (!p) return { ok: false, error: "Savatdagi mahsulot endi mavjud emas. Savatni yangilang." };
    if (qtyById.get(p.id)! > p.stock)
      return { ok: false, error: p.stock ? `${p.name}: omborda faqat ${p.stock} ta qoldi` : `${p.name} tugab qoldi` };
    const colors: string[] = JSON.parse(p.colors);
    const sizes: string[] = JSON.parse(p.sizes);
    if (colors.length ? !colors.includes(it.color ?? "") : it.color) return { ok: false, error: `${p.name}: rangni qayta tanlang` };
    if (sizes.length ? !sizes.includes(it.size ?? "") : it.size) return { ok: false, error: `${p.name}: o'lchamni qayta tanlang` };
    lines.push({ productId: p.id, name: p.name, image: JSON.parse(p.images)[0], price: p.price, quantity: it.quantity, color: it.color, size: it.size });
  }
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  return { ok: true, lines, totals: computeTotals(subtotal, coupon, delivery, now) };
}
