"use server";
import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkoutSchema, priceOrder, simulatePayment, type CheckoutInput } from "@/lib/checkout";
import { couponError } from "@/lib/pricing";

export type PlaceOrderResult = { ok: true; orderId: string } | { ok: false; error: string; field?: string };

class OrderError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}

export async function placeOrder(input: CheckoutInput): Promise<PlaceOrderResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Buyurtma berish uchun hisobingizga kiring" };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue.message, field: issue.path.join(".") };
  }
  const data = parsed.data;

  if (data.payment === "card") {
    const declined = simulatePayment(data.card);
    if (declined) return { ok: false, error: declined, field: "card" };
  }

  try {
    const order = await db.$transaction(async (tx) => {
      const products = await tx.product.findMany({ where: { id: { in: data.items.map((i) => i.productId) } } });
      const coupon = data.couponCode ? await tx.coupon.findUnique({ where: { code: data.couponCode } }) : null;
      const priced = priceOrder(products, data.items, coupon, data.delivery);
      if (!priced.ok) throw new OrderError(priced.error);
      if (data.expectedTotal !== undefined && data.expectedTotal !== priced.totals.total)
        throw new OrderError("Narxlar yangilandi. Yangi summani tekshirib, qayta tasdiqlang.", "prices");
      if (data.couponCode) {
        const err = couponError(coupon, priced.totals.subtotal);
        if (err) throw new OrderError(err);
      }

      // Conditional decrement: fails if a concurrent order took the stock first.
      for (const l of priced.lines) {
        const { count } = await tx.product.updateMany({
          where: { id: l.productId, stock: { gte: l.quantity } },
          data: { stock: { decrement: l.quantity }, sold: { increment: l.quantity } },
        });
        if (count !== 1) throw new OrderError(`${l.name} tugab qoldi. Savatni yangilang.`);
      }
      if (coupon) {
        const { count } = await tx.coupon.updateMany({
          where: { id: coupon.id, OR: [{ usageLimit: null }, { used: { lt: coupon.usageLimit ?? 0 } }] },
          data: { used: { increment: 1 } },
        });
        if (count !== 1) throw new OrderError("Promokod limiti tugagan");
      }

      const last = await tx.order.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
      if (data.saveAddress) {
        const exists = await tx.address.findFirst({ where: { userId: user.id, address: data.address.address, city: data.address.city } });
        if (!exists) await tx.address.create({ data: { ...data.address, userId: user.id } });
      }
      return tx.order.create({
        data: {
          number: (last?.number ?? 100000) + 1,
          status: data.payment === "card" ? "PAID" : "PENDING",
          ...priced.totals,
          couponCode: coupon?.code ?? null,
          ...data.address,
          note: data.note || null,
          delivery: data.delivery,
          payment: data.payment,
          userId: user.id,
          items: { create: priced.lines.map((l) => ({ ...l, color: l.color ?? null, size: l.size ?? null })) },
        },
      });
    });
    updateTag("catalog");
    return { ok: true, orderId: order.id };
  } catch (e) {
    if (e instanceof OrderError) return { ok: false, error: e.message, field: e.field };
    console.error("placeOrder failed", e);
    return { ok: false, error: "Buyurtmani saqlab bo'lmadi. Birozdan keyin qayta urinib ko'ring." };
  }
}
