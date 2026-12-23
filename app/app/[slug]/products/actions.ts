"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, parseForm, productEditInput, productInput, variantInput } from "@/lib/validation";
import { attempt, failed } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { addVariant, createProduct, updateProduct, updateVariant } from "@/server/services/catalog";

// Catalogue (PRD C, USER_FLOWS 2). Access is re-checked here and again in the service.

export async function createProductAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(productInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  let id: string;
  try {
    ({ id } = await createProduct(
      actor,
      { name: d.productName, brand: d.brand, category: d.category, isSerialized: d.isSerialized, warrantyMonths: d.warrantyMonths },
      { name: d.variantName, sku: d.sku, barcode: d.barcode, price: d.price, cost: d.cost },
    ));
  } catch (e) {
    return failed(e, parsed.values);
  }
  revalidatePath(`/app/${slug}`, "layout");
  redirect(`/app/${slug}/products/${id}`);
}

export async function updateProductAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(productEditInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  return attempt(
    slug,
    () => updateProduct(actor, id, { name: d.productName, brand: d.brand, category: d.category, isSerialized: d.isSerialized, warrantyMonths: d.warrantyMonths, isActive: d.isActive }),
    { notice: "common.saved" },
    parsed.values,
  );
}

export async function addVariantAction(slug: string, productId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(variantInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  return attempt(slug, () => addVariant(actor, productId, { name: d.variantName, sku: d.sku, barcode: d.barcode, price: d.price, cost: d.cost }), { notice: "products.variantAdded" }, parsed.values);
}

export async function updateVariantAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(variantInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  return attempt(slug, () => updateVariant(actor, id, { name: d.variantName, sku: d.sku, barcode: d.barcode, price: d.price, cost: d.cost, isActive: d.isActive }), { notice: "common.saved" }, parsed.values);
}
