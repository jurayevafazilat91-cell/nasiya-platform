import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { branches, productVariants, products } from "@/db/schema";
import type { Permission } from "@/server/authz/permissions";
import { audit, ensure, inScope, inTenant, mapPgError, outer, requireId, ServiceError } from "@/server/services/context";
import { ensureWithinLimit } from "@/server/services/settings";
import type { Membership } from "@/server/services/tenancy";

// Catalog (PRD C-1, C-2): products, their variants and prices. There is no stock count (D-027).

const READERS: Permission[] = ["product.manage", "sale.create"];
const fail = (e: unknown) => mapPgError(e, { product_variants_tenant_id_sku_key: "skuTaken" });

// ILIKE pattern for user text, with its wildcards escaped.
export const contains = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export type ProductInput = { name: string; brand: string | null; category: string | null; isSerialized: boolean; warrantyMonths: number | null };
export type VariantInput = { name: string; sku: string; barcode: string | null; price: bigint; cost: bigint };

const hideCost = <T extends { cost: bigint | null }>(actor: Membership, rows: T[]) =>
  actor.permissions.has("cost.view") ? rows : rows.map((r) => ({ ...r, cost: null }));

export async function listProducts(actor: Membership, filter: { q?: string } = {}) {
  ensure(actor, ...READERS);
  return inTenant(actor, async (tx) => {
    const q = filter.q?.trim();
    const match = q
      ? or(
          ilike(products.name, contains(q)),
          ilike(products.brand, contains(q)),
          sql`exists (select 1 from product_variants v where v.product_id = ${outer(products.id)} and (v.sku ilike ${contains(q)} or v.barcode = ${q}))`,
        )
      : undefined;
    const list = await tx.select().from(products).where(match).orderBy(desc(products.isActive), asc(products.name)).limit(300);
    if (list.length === 0) return [];
    const variants = await tx.select().from(productVariants).where(inArray(productVariants.productId, list.map((p) => p.id))).orderBy(asc(productVariants.createdAt));
    return list.map((p) => ({ ...p, variants: hideCost(actor, variants.filter((v) => v.productId === p.id)) }));
  });
}

export async function getProduct(actor: Membership, id: string) {
  ensure(actor, ...READERS);
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [product] = await tx.select().from(products).where(eq(products.id, id));
    if (!product) throw new ServiceError("notFound");
    const variants = hideCost(actor, await tx.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(asc(productVariants.createdAt)));
    return { product, variants };
  });
}

export async function createProduct(actor: Membership, product: ProductInput, variant: VariantInput) {
  ensure(actor, "product.manage");
  return inTenant(actor, async (tx) => {
    await ensureWithinLimit(tx, "products");
    const [p] = await tx.insert(products).values({ tenantId: actor.tenant.id, ...product }).returning({ id: products.id });
    await tx.insert(productVariants).values({ tenantId: actor.tenant.id, productId: p.id, ...variant });
    await audit(tx, actor, { action: "product.create", objectType: "product", objectId: p.id, diff: { name: product.name, sku: variant.sku, price: variant.price.toString() } });
    return p;
  }).catch(fail);
}

export async function updateProduct(actor: Membership, id: string, input: ProductInput & { isActive: boolean }) {
  ensure(actor, "product.manage");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [before] = await tx.select().from(products).where(eq(products.id, id)).for("update");
    if (!before) throw new ServiceError("notFound");
    if (!before.isActive && input.isActive) await ensureWithinLimit(tx, "products");
    await tx.update(products).set(input).where(eq(products.id, id));
    await audit(tx, actor, { action: "product.update", objectType: "product", objectId: id, diff: { name: input.name, isActive: input.isActive } });
  });
}

export async function addVariant(actor: Membership, productId: string, variant: VariantInput) {
  ensure(actor, "product.manage");
  requireId(productId);
  return inTenant(actor, async (tx) => {
    const [p] = await tx.select({ id: products.id }).from(products).where(eq(products.id, productId));
    if (!p) throw new ServiceError("notFound");
    const [v] = await tx.insert(productVariants).values({ tenantId: actor.tenant.id, productId, ...variant }).returning({ id: productVariants.id });
    await audit(tx, actor, { action: "variant.create", objectType: "variant", objectId: v.id, diff: { sku: variant.sku, price: variant.price.toString() } });
    return v;
  }).catch(fail);
}

// Price changes apply to future sales only; past sale lines keep their own price.
export async function updateVariant(actor: Membership, id: string, input: VariantInput & { isActive: boolean }) {
  ensure(actor, "product.manage");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const [before] = await tx.select().from(productVariants).where(eq(productVariants.id, id));
    if (!before) throw new ServiceError("notFound");
    // Without cost.view the cost field is not shown, so it must not be overwritten either.
    const cost = actor.permissions.has("cost.view") ? input.cost : before.cost;
    await tx.update(productVariants).set({ ...input, cost }).where(eq(productVariants.id, id));
    await audit(tx, actor, {
      action: "variant.update",
      objectType: "variant",
      objectId: id,
      diff: { sku: input.sku, price: { from: before.price.toString(), to: input.price.toString() }, isActive: input.isActive },
    });
  }).catch(fail);
}

// POS search (PRD E-1): name, SKU or barcode.
export async function searchForSale(actor: Membership, q: string) {
  ensure(actor, "sale.create");
  const query = q.trim();
  if (query.length < 2) return [];
  return inTenant(actor, async (tx) => {
    const rows = await tx
      .select({
        variantId: productVariants.id,
        productName: products.name,
        variantName: productVariants.name,
        sku: productVariants.sku,
        price: productVariants.price,
        isSerialized: products.isSerialized,
      })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(
        and(
          or(ilike(products.name, contains(query)), ilike(productVariants.name, contains(query)), ilike(productVariants.sku, contains(query)), eq(productVariants.barcode, query)),
          eq(productVariants.isActive, true),
          eq(products.isActive, true),
        ),
      )
      .orderBy(asc(products.name))
      .limit(20);
    return rows.map((r) => ({ ...r, price: r.price.toString() }));
  });
}

// Branches the actor may pick in forms: active ones in their scope.
export async function myBranches(actor: Membership) {
  return inTenant(actor, (tx) =>
    tx.select({ id: branches.id, name: branches.name }).from(branches).where(and(eq(branches.isActive, true), inScope(actor, branches.id))).orderBy(asc(branches.createdAt)),
  );
}
