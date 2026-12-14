import { z } from "zod";

export const slugify = (s: string) =>
  s.toLowerCase().replace(/['ʻ’`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const lines = (s: string) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const list = z.string().default("").transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean));
const int = (min = 0) => z.coerce.number().int().min(min).max(1_000_000_000);
const optionalInt = z.string().default("").transform((s, ctx) => {
  if (!s.trim()) return null;
  const n = Number(s);
  if (!Number.isInteger(n) || n < 0) {
    ctx.addIssue({ code: "custom", message: "Butun son kiriting" });
    return z.NEVER;
  }
  return n;
});

// next/image only optimizes hosts listed in next.config remotePatterns.
const imageUrl = z.string().url().refine((u) => new URL(u).protocol === "https:" && new URL(u).hostname === "images.unsplash.com", "Rasm https://images.unsplash.com dan bo'lishi kerak");

export const productFormSchema = z
  .object({
    name: z.string().trim().min(2, "Nomini kiriting").max(120),
    brand: z.string().trim().min(1, "Brendni kiriting").max(60),
    categoryId: z.string().min(1, "Kategoriyani tanlang"),
    description: z.string().trim().min(10, "Tavsif kamida 10 belgi").max(4000),
    price: int(1),
    oldPrice: optionalInt,
    stock: int(0),
    images: z.string().transform(lines).pipe(z.array(imageUrl).min(1, "Kamida bitta rasm URL").max(8)),
    colors: list,
    sizes: list,
    specs: z.string().default("").transform((s) =>
      Object.fromEntries(lines(s).map((l) => l.split(/:([^]*)/).map((x) => x.trim())).filter(([k, v]) => k && v).map(([k, v]) => [k, v])),
    ),
    featured: z.string().optional().transform((v) => v === "on"),
  })
  .refine((p) => p.oldPrice === null || p.oldPrice > p.price, { path: ["oldPrice"], message: "Eski narx joriy narxdan katta bo'lishi kerak" });
export type ProductForm = z.infer<typeof productFormSchema>;

export const couponFormSchema = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "3–20 ta lotin harf/raqam"),
    type: z.enum(["PERCENT", "FIXED"]),
    value: int(1),
    minSubtotal: optionalInt.transform((n) => n ?? 0),
    usageLimit: optionalInt,
    expiresAt: z.string().default("").transform((s) => (s ? new Date(`${s}T23:59:59+05:00`) : null)),
  })
  .refine((c) => c.type !== "PERCENT" || c.value <= 90, { path: ["value"], message: "Foiz 90 dan oshmasin" });

const FLOW = ["PENDING", "PAID", "SHIPPED", "DELIVERED"];
/** Orders only move forward; any open order can be cancelled; cancelled/delivered are final. */
export function canTransition(from: string, to: string) {
  if (from === to || from === "CANCELLED" || from === "DELIVERED") return false;
  if (to === "CANCELLED") return true;
  return FLOW.indexOf(to) > FLOW.indexOf(from);
}

/** Revenue per local day for the last `days` days (oldest first), excluding cancelled orders. */
export function dailyRevenue(orders: { createdAt: Date; total: number; status: string }[], days: number, now = new Date()) {
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const out = Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (days - 1 - i));
    return { date: d, key: key(d), total: 0, count: 0 };
  });
  const idx = new Map(out.map((b, i) => [b.key, i]));
  for (const o of orders) {
    if (o.status === "CANCELLED") continue;
    const i = idx.get(key(o.createdAt));
    if (i !== undefined) {
      out[i].total += o.total;
      out[i].count++;
    }
  }
  return out.map(({ date, total, count }) => ({ date, total, count }));
}
