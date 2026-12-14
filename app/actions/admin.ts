"use server";
import { redirect } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canTransition, couponFormSchema, productFormSchema, slugify } from "@/lib/admin";
import { STATUSES } from "@/lib/orders";
import { idSchema, type FormState } from "@/lib/validators";

// Every action re-checks the role: server actions are public endpoints regardless of which page renders them.

export async function saveProduct(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = form.get("id")?.toString() || null;
  const parsed = productFormSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: parsed.error.flatten().fieldErrors, error: "Maydonlarni tekshiring" };
  const p = parsed.data;
  if (!(await db.category.findUnique({ where: { id: p.categoryId }, select: { id: true } }))) return { fields: { categoryId: ["Kategoriya topilmadi"] } };

  const data = {
    name: p.name, brand: p.brand, description: p.description, price: p.price, oldPrice: p.oldPrice, stock: p.stock,
    images: JSON.stringify(p.images), colors: JSON.stringify(p.colors), sizes: JSON.stringify(p.sizes), specs: JSON.stringify(p.specs),
    featured: p.featured, categoryId: p.categoryId,
  };
  if (id) {
    await db.product.update({ where: { id }, data });
  } else {
    const base = slugify(p.name) || "mahsulot";
    let slug = base;
    for (let n = 2; await db.product.findUnique({ where: { slug }, select: { id: true } }); n++) slug = `${base}-${n}`;
    await db.product.create({ data: { ...data, slug } });
  }
  updateTag("catalog");
  redirect("/admin/products?saved=1");
}

export async function deleteProduct(rawId: string): Promise<{ error?: string }> {
  await requireAdmin();
  const id = idSchema.parse(rawId);
  const sold = await db.orderItem.count({ where: { productId: id } });
  if (sold) return { error: "Bu mahsulot buyurtmalarda bor. O'chirish o'rniga zaxirani 0 qiling." };
  await db.product.delete({ where: { id } });
  updateTag("catalog");
  return {};
}

export async function updateOrderStatus(rawId: string, status: string): Promise<{ error?: string }> {
  await requireAdmin();
  const id = idSchema.parse(rawId);
  if (!STATUSES.includes(status)) return { error: "Noma'lum holat" };
  const order = await db.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) return { error: "Buyurtma topilmadi" };
  if (!canTransition(order.status, status)) return { error: "Bu holatga o'tkazib bo'lmaydi" };

  const changed = await db.$transaction(async (tx) => {
    // Status is re-checked in the WHERE so two admins can't cancel (and restock) the same order twice.
    const { count } = await tx.order.updateMany({ where: { id, status: order.status }, data: { status } });
    if (count !== 1) return false;
    if (status === "CANCELLED") {
      for (const it of order.items)
        await tx.product.update({ where: { id: it.productId }, data: { stock: { increment: it.quantity }, sold: { decrement: it.quantity } } });
      if (order.couponCode) // give the coupon use back
        await tx.coupon.updateMany({ where: { code: order.couponCode, used: { gt: 0 } }, data: { used: { decrement: 1 } } });
    }
    return true;
  });
  if (!changed) return { error: "Buyurtma holati o'zgargan, sahifani yangilang" };
  if (status === "CANCELLED") updateTag("catalog");
  refresh();
  return {};
}

export async function createCoupon(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = couponFormSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: parsed.error.flatten().fieldErrors };
  if (await db.coupon.findUnique({ where: { code: parsed.data.code } })) return { fields: { code: ["Bu kod allaqachon bor"] } };
  await db.coupon.create({ data: parsed.data });
  refresh();
  return { ok: true };
}

export async function toggleCoupon(rawId: string) {
  await requireAdmin();
  const id = idSchema.parse(rawId);
  const c = await db.coupon.findUnique({ where: { id } });
  if (c) await db.coupon.update({ where: { id }, data: { active: !c.active } });
  refresh();
}

export async function deleteCoupon(rawId: string) {
  await requireAdmin();
  const id = idSchema.parse(rawId);
  await db.coupon.deleteMany({ where: { id } });
  refresh();
}
