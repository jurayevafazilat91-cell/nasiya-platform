"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formatPhone, quoteInput, saleInput } from "@/lib/validation";
import { requireMember } from "@/server/auth/session";
import { searchForSale } from "@/server/services/catalog";
import { ServiceError } from "@/server/services/context";
import { listCustomers } from "@/server/services/customers";
import { completeSale, quoteInstallment, type SoldBefore } from "@/server/services/sales";

// The POS screen's server calls (USER_FLOWS 5 and 6). Money crosses the wire as digit strings.

type Refusal = { error: string };
const refuse = (e: unknown): Refusal => {
  if (e instanceof ServiceError) return { error: e.code };
  throw e;
};
const json = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export async function searchProductsAction(slug: string, q: string) {
  const actor = await requireMember(slug);
  try {
    return { items: await searchForSale(actor, String(q).slice(0, 100)) };
  } catch (e) {
    return refuse(e);
  }
}

export async function searchCustomersAction(slug: string, q: string) {
  const actor = await requireMember(slug);
  const query = String(q).trim().slice(0, 100);
  if (query.length < 2) return { items: [] };
  const rows = await listCustomers(actor, { q: query });
  return { items: rows.slice(0, 8).map((r) => ({ id: r.id, fullName: r.fullName, phone: formatPhone(r.phone), openAgreements: r.openAgreements })) };
}

export async function quoteAction(slug: string, raw: string) {
  const actor = await requireMember(slug);
  const parsed = quoteInput.safeParse(json(raw));
  if (!parsed.success) return { error: "badRequest" };
  try {
    const { calc, warnings, blocked } = await quoteInstallment(actor, parsed.data);
    return {
      total: calc.total.toString(),
      financed: calc.financed.toString(),
      overpaymentPercent: calc.overpaymentPercent,
      annualMarkupPercent: calc.annualMarkupPercent,
      items: calc.items.map((i) => ({ seq: i.seq, dueDate: i.dueDate, amount: i.amount.toString() })),
      warnings,
      blocked,
    };
  } catch (e) {
    return refuse(e);
  }
}

// Success leaves the screen: the receipt for a cash sale, the agreement for an installment one.
export async function completeSaleAction(slug: string, raw: string): Promise<Refusal & { sold?: SoldBefore[] }> {
  const actor = await requireMember(slug);
  const parsed = saleInput.safeParse(json(raw));
  if (!parsed.success) return { error: "badRequest" };
  const { terms, ...rest } = parsed.data;
  let done: Awaited<ReturnType<typeof completeSale>>;
  try {
    done = await completeSale(actor, { ...rest, terms: terms ?? undefined });
  } catch (e) {
    if (e instanceof ServiceError && e.code === "serialSold") return { error: e.code, sold: e.data as SoldBefore[] };
    return refuse(e);
  }
  revalidatePath(`/app/${slug}`, "layout");
  redirect(done.agreementId ? `/app/${slug}/agreements/${done.agreementId}` : `/app/${slug}/sales/${done.id}`);
}
