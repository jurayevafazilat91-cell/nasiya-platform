import { cacheLife, cacheTag } from "next/cache";
import { db } from "./db";
import { toDTO } from "./products";

const catSelect = { category: { select: { slug: true, name: true } } } as const;

export async function getCategories() {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const cats = await db.category.findMany({ include: { _count: { select: { products: true } } }, orderBy: { name: "asc" } });
  return cats.map((c) => ({ ...c, count: c._count.products }));
}

export async function getFeatured() {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const rows = await db.product.findMany({ where: { featured: true }, include: catSelect, take: 8, orderBy: { sold: "desc" } });
  return rows.map(toDTO);
}

export async function getNewest(take = 8) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const rows = await db.product.findMany({ include: catSelect, take, orderBy: { createdAt: "desc" } });
  return rows.map(toDTO);
}

export async function getDeals(take = 8) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const rows = await db.product.findMany({ where: { oldPrice: { not: null } }, include: catSelect });
  return rows
    .map(toDTO)
    .sort((a, b) => b.oldPrice! / b.price - a.oldPrice! / a.price)
    .slice(0, take);
}

export async function getProductBySlug(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const p = await db.product.findUnique({ where: { slug }, include: catSelect });
  return p ? toDTO(p) : null;
}

export async function getRelated(productId: string, categoryId: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const rows = await db.product.findMany({
    where: { categoryId, id: { not: productId } },
    include: catSelect,
    take: 4,
    orderBy: { sold: "desc" },
  });
  return rows.map(toDTO);
}

export async function getReviews(productId: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog", `reviews-${productId}`);
  return db.review.findMany({
    where: { productId },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function getProductsByIds(ids: string[]) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const rows = await db.product.findMany({ where: { id: { in: ids } }, include: catSelect });
  return rows.map(toDTO);
}
