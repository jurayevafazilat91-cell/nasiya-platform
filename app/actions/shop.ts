"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { couponError, type CouponLike } from "@/lib/pricing";
import { getProductsByIds } from "@/lib/queries";

export type CouponResult = { ok: true; code: string; coupon: CouponLike } | { ok: false; error: string };

export async function checkCoupon(rawCode: string, subtotal: number): Promise<CouponResult> {
  const code = z.string().trim().toUpperCase().max(32).safeParse(rawCode);
  const sum = z.number().int().min(0).safeParse(subtotal);
  if (!code.success || !code.data || !sum.success) return { ok: false, error: "Promokodni kiriting" };
  const c = await db.coupon.findUnique({ where: { code: code.data } });
  const error = couponError(c, sum.data);
  if (error || !c) return { ok: false, error: error ?? "Bunday promokod topilmadi" };
  const { type, value, minSubtotal, active, expiresAt, usageLimit, used } = c;
  return { ok: true, code: c.code, coupon: { type, value, minSubtotal, active, expiresAt, usageLimit, used } };
}

/** Catalog data for a list of ids (wishlist page and cart price refresh). */
export async function getWishlistProducts(ids: unknown) {
  const parsed = z.array(z.string().max(40)).max(200).safeParse(ids);
  if (!parsed.success || parsed.data.length === 0) return [];
  const products = await getProductsByIds([...parsed.data].sort());
  return parsed.data.map((id) => products.find((p) => p.id === id)).filter((p) => !!p);
}

export async function quickSearch(raw: unknown) {
  const q = z.string().trim().min(1).max(60).safeParse(raw);
  if (!q.success) return { products: [], categories: [] };
  const [products, categories] = await Promise.all([
    db.product.findMany({
      where: { OR: [{ name: { contains: q.data } }, { brand: { contains: q.data } }] },
      select: { id: true, slug: true, name: true, brand: true, price: true, images: true },
      orderBy: { sold: "desc" },
      take: 6,
    }),
    db.category.findMany({ where: { name: { contains: q.data } }, select: { slug: true, name: true }, take: 3 }),
  ]);
  return { products: products.map((p) => ({ ...p, image: JSON.parse(p.images)[0] as string, images: undefined })), categories };
}
