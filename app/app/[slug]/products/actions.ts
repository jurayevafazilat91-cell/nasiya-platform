"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  adjustInput,
  type FormState,
  lowStockInput,
  parseForm,
  parseUnitCodes,
  productEditInput,
  productInput,
  receiveInput,
  transferInput,
  variantInput,
  writeOffInput,
} from "@/lib/validation";
import { attempt, failed } from "@/server/actions";
import { requirePermission } from "@/server/auth/session";
import { addVariant, adjustStock, createProduct, receiveStock, receiveTransfer, sendTransfer, setLowStock, updateProduct, updateVariant, writeOffUnit } from "@/server/services/catalog";

// Catalogue and stock (PRD C, USER_FLOWS 3). Access is re-checked here and again in the service.

export async function createProductAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "product.manage");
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
  const actor = await requirePermission(slug, "product.manage");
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
  const actor = await requirePermission(slug, "product.manage");
  const parsed = parseForm(variantInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  return attempt(slug, () => addVariant(actor, productId, { name: d.variantName, sku: d.sku, barcode: d.barcode, price: d.price, cost: d.cost }), { notice: "products.variantAdded" }, parsed.values);
}

export async function updateVariantAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "product.manage");
  const parsed = parseForm(variantInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  return attempt(slug, () => updateVariant(actor, id, { name: d.variantName, sku: d.sku, barcode: d.barcode, price: d.price, cost: d.cost, isActive: d.isActive }), { notice: "common.saved" }, parsed.values);
}

export async function setLowStockAction(slug: string, variantId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "inventory.adjust");
  const parsed = parseForm(lowStockInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => setLowStock(actor, parsed.data.branchId, variantId, parsed.data.lowStock), { notice: "common.saved" }, parsed.values);
}

export async function receiveStockAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "inventory.receive");
  const parsed = parseForm(receiveInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  const units = parseUnitCodes(d.codes);
  return attempt(
    slug,
    () => receiveStock(actor, { branchId: d.branchId, variantId: d.variantId, qty: d.qty ?? units.length, unitCost: d.unitCost, units, note: d.note }),
    { notice: "inventory.received" },
    parsed.values,
  );
}

export async function adjustStockAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "inventory.adjust");
  const parsed = parseForm(adjustInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => adjustStock(actor, parsed.data), { notice: "inventory.adjusted" }, parsed.values);
}

export async function writeOffUnitAction(slug: string, unitId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "inventory.adjust");
  const parsed = parseForm(writeOffInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => writeOffUnit(actor, unitId, parsed.data.reason), { notice: "inventory.writtenOff" }, parsed.values);
}

export async function sendTransferAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "inventory.transfer");
  const parsed = parseForm(transferInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  const lines = d.variantId && d.qty ? [{ variantId: d.variantId, qty: d.qty }] : [];
  const unitCodes = d.codes.split(/\s+/).filter(Boolean);
  return attempt(slug, () => sendTransfer(actor, { fromBranchId: d.fromBranchId, toBranchId: d.toBranchId, lines, unitCodes, note: d.note }), { notice: "inventory.sent" }, parsed.values);
}

export async function receiveTransferAction(slug: string, transferId: string): Promise<FormState> {
  const actor = await requirePermission(slug, "inventory.receive");
  return attempt(slug, () => receiveTransfer(actor, transferId), { notice: "inventory.transferReceived" });
}
