"use server";

import { type FormState, parseForm, reasonInput, returnInput } from "@/lib/validation";
import { attempt } from "@/server/actions";
import { requirePermission } from "@/server/auth/session";
import { cancelInstallmentSale, returnSaleLines } from "@/server/services/sales";

// Returns of cash sales and cancellation of installment sales (PRD D-5, USER_FLOWS 7).

export async function returnSaleAction(slug: string, saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "sale.return");
  const parsed = parseForm(returnInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => returnSaleLines(actor, saleId, parsed.data.itemIds, parsed.data.reason), { notice: "sales.returned" }, parsed.values);
}

export async function cancelSaleAction(slug: string, saleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "sale.cancel");
  const parsed = parseForm(reasonInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => cancelInstallmentSale(actor, saleId, parsed.data.reason), { notice: "sales.cancelled" }, parsed.values);
}
