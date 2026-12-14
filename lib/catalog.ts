import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";

export const SORTS = {
  popular: { label: "Mashhurlari", orderBy: [{ sold: "desc" }] },
  new: { label: "Yangilari", orderBy: [{ createdAt: "desc" }] },
  cheap: { label: "Avval arzonlari", orderBy: [{ price: "asc" }] },
  expensive: { label: "Avval qimmatlari", orderBy: [{ price: "desc" }] },
  rating: { label: "Reyting bo'yicha", orderBy: [{ rating: "desc" }, { reviewCount: "desc" }] },
} as const satisfies Record<string, { label: string; orderBy: Prisma.ProductOrderByWithRelationInput[] }>;
export type Sort = keyof typeof SORTS;

export const PAGE_SIZE = 12;

export type CatalogFilters = {
  q?: string;
  category?: string;
  min?: number;
  max?: number;
  rating?: number;
  stock?: boolean;
  sale?: boolean;
  sort: Sort;
  page: number;
};

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const ok = <T>(schema: z.ZodType<T>, v: unknown): T | undefined => {
  const r = schema.safeParse(v);
  return r.success ? r.data : undefined;
};

const money = z.coerce.number().int().min(0).max(1_000_000_000);

export function parseCatalogParams(raw: Raw): CatalogFilters {
  const f: CatalogFilters = {
    sort: ok(z.enum(Object.keys(SORTS) as [Sort, ...Sort[]]), first(raw.sort)) ?? "popular",
    page: ok(z.coerce.number().int().min(1).max(1000), first(raw.page)) ?? 1,
  };
  const q = first(raw.q)?.trim().slice(0, 80);
  if (q) f.q = q;
  const category = ok(z.string().regex(/^[a-z0-9-]{1,40}$/), first(raw.category));
  if (category) f.category = category;
  const min = ok(money, first(raw.min));
  if (min !== undefined && first(raw.min) !== "") f.min = min;
  const max = ok(money, first(raw.max));
  if (max !== undefined && first(raw.max) !== "") f.max = max;
  const rating = ok(z.coerce.number().int().min(1).max(5), first(raw.rating));
  if (rating) f.rating = rating;
  if (first(raw.stock) === "1") f.stock = true;
  if (first(raw.sale) === "1") f.sale = true;
  return f;
}

export function buildWhere(f: CatalogFilters): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [];
  if (f.q) and.push({ OR: [{ name: { contains: f.q } }, { brand: { contains: f.q } }, { description: { contains: f.q } }] });
  if (f.category) and.push({ category: { slug: f.category } });
  if (f.min !== undefined) and.push({ price: { gte: f.min } });
  if (f.max !== undefined) and.push({ price: { lte: f.max } });
  if (f.rating) and.push({ rating: { gte: f.rating } });
  if (f.stock) and.push({ stock: { gt: 0 } });
  if (f.sale) and.push({ oldPrice: { not: null } });
  return { AND: and };
}

export const buildOrderBy = (sort: Sort) => SORTS[sort].orderBy;

export function toQueryString(f: Partial<CatalogFilters>): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.category) p.set("category", f.category);
  if (f.min !== undefined) p.set("min", String(f.min));
  if (f.max !== undefined) p.set("max", String(f.max));
  if (f.rating) p.set("rating", String(f.rating));
  if (f.stock) p.set("stock", "1");
  if (f.sale) p.set("sale", "1");
  if (f.sort && f.sort !== "popular") p.set("sort", f.sort);
  if (f.page && f.page > 1) p.set("page", String(f.page));
  return p.toString();
}
