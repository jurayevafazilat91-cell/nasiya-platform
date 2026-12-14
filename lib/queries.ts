import { cacheLife, cacheTag } from "next/cache";
import { db } from "./db";
import { toDTO } from "./products";
import { buildOrderBy, buildWhere, PAGE_SIZE, type CatalogFilters } from "./catalog";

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

export async function searchProducts(f: CatalogFilters) {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const where = buildWhere(f);
  const [total, rows, bounds] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, include: catSelect, orderBy: buildOrderBy(f.sort), skip: (f.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.product.aggregate({ _min: { price: true }, _max: { price: true } }),
  ]);
  return {
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    products: rows.map(toDTO),
    priceRange: [bounds._min.price ?? 0, bounds._max.price ?? 0] as const,
  };
}

export async function getAllSlugs() {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return db.product.findMany({ select: { slug: true } });
}
