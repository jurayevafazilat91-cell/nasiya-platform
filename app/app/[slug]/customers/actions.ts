"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { customerInput, type FormState, mergeInput, parseForm, refundInput } from "@/lib/validation";
import { attempt, failed } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { ServiceError } from "@/server/services/context";
import { createCustomer, deleteCustomer, mergeCustomers, updateCustomer } from "@/server/services/customers";
import { refundCredit } from "@/server/services/payments";
import { issuePortalLink, revokePortalLinks } from "@/server/services/portal";
import { issueTelegramLink, unlinkTelegram } from "@/server/services/telegram";

// Customers (PRD D-1…D-5, USER_FLOWS 10).

const toInput = (d: { fullName: string; phone: string; phone2: string | null; address: string | null; notes: string | null; consentTelegram: boolean; consentSms: boolean }) => ({
  fullName: d.fullName,
  phone: d.phone,
  phone2: d.phone2,
  address: d.address,
  notes: d.notes,
  consent: { telegram: d.consentTelegram, sms: d.consentSms },
});

export async function createCustomerAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(customerInput, formData);
  if (!parsed.ok) return parsed.state;
  let result: Awaited<ReturnType<typeof createCustomer>>;
  try {
    result = await createCustomer(actor, toInput(parsed.data), parsed.data.confirmDuplicate);
  } catch (e) {
    return failed(e, parsed.values);
  }
  // D-2: the same phone is already a customer; the user ticks "create anyway" to continue.
  if ("duplicates" in result) return { error: "duplicatePhone", values: parsed.values };
  revalidatePath(`/app/${slug}`, "layout");
  redirect(`/app/${slug}/customers/${result.id}`);
}

export async function updateCustomerAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(customerInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => updateCustomer(actor, id, toInput(parsed.data)), { notice: "common.saved" }, parsed.values);
}

export async function mergeCustomerAction(slug: string, fromId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(mergeInput, formData);
  if (!parsed.ok) return parsed.state;
  try {
    await mergeCustomers(actor, fromId, parsed.data.intoId);
  } catch (e) {
    return failed(e, parsed.values);
  }
  revalidatePath(`/app/${slug}`, "layout");
  redirect(`/app/${slug}/customers/${parsed.data.intoId}`);
}

export async function deleteCustomerAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  if (formData.get("confirm") !== "on") return { error: "deleteNotConfirmed" };
  try {
    await deleteCustomer(actor, id);
  } catch (e) {
    return failed(e);
  }
  revalidatePath(`/app/${slug}`, "layout");
  redirect(`/app/${slug}/customers`);
}

export async function refundCreditAction(slug: string, customerId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(refundInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => refundCredit(actor, { customerId, ...parsed.data }), { notice: "customers.refunded" }, parsed.values);
}

// The new link is shown once to the seller, who passes it to the customer (D-005).
export async function issuePortalAction(slug: string, customerId: string): Promise<{ path?: string; error?: string }> {
  const actor = await requireMember(slug);
  try {
    return await issuePortalLink(actor, customerId);
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.code };
    throw e;
  }
}

export async function revokePortalAction(slug: string, customerId: string): Promise<FormState> {
  const actor = await requireMember(slug);
  return attempt(slug, () => revokePortalLinks(actor, customerId), { notice: "customers.portalRevoked" });
}

// The link that connects the customer's Telegram to the store's bot (D-035).
export async function issueTelegramAction(slug: string, customerId: string): Promise<{ path?: string; error?: string }> {
  const actor = await requireMember(slug);
  try {
    return await issueTelegramLink(actor, customerId);
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.code };
    throw e;
  }
}

export async function unlinkTelegramAction(slug: string, customerId: string): Promise<FormState> {
  const actor = await requireMember(slug);
  return attempt(slug, () => unlinkTelegram(actor, customerId), { notice: "customers.telegramUnlinked" });
}
