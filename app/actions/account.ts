"use server";
import { refresh, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasPurchased } from "@/lib/purchases";
import { idSchema, profileSchema, reviewSchema, type FormState } from "@/lib/validators";

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Hisobingizga qayta kiring" };
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: parsed.error.flatten().fieldErrors };
  await db.user.update({ where: { id: user.id }, data: parsed.data });
  refresh();
  return { ok: true };
}

export async function deleteAddress(rawId: string) {
  const user = await getCurrentUser();
  if (!user) return;
  const id = idSchema.parse(rawId);
  await db.address.deleteMany({ where: { id, userId: user.id } }); // scoped to owner
  refresh();
}

export async function submitReview(_: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sharh qoldirish uchun hisobingizga kiring" };
  const parsed = reviewSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fields: parsed.error.flatten().fieldErrors };
  const { productId, rating, comment } = parsed.data;
  if (!(await hasPurchased(user.id, productId))) return { error: "Faqat sotib olgan mahsulotingizga sharh yoza olasiz" };

  await db.$transaction(async (tx) => {
    await tx.review.upsert({
      where: { productId_userId: { productId, userId: user.id } },
      create: { productId, userId: user.id, rating, comment },
      update: { rating, comment, createdAt: new Date() },
    });
    const agg = await tx.review.aggregate({ where: { productId }, _avg: { rating: true }, _count: true });
    await tx.product.update({ where: { id: productId }, data: { rating: agg._avg.rating ?? 0, reviewCount: agg._count } });
  });
  updateTag("catalog");
  return { ok: true };
}
