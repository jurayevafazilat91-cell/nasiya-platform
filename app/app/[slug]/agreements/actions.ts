"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { confirmInput, type FormState, parseForm, paymentInput } from "@/lib/validation";
import { attempt, failed } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { confirmAgreement, setDisputed } from "@/server/services/agreements";
import { recordPayment } from "@/server/services/payments";
import { remind } from "@/server/services/reminders";

// Agreements and their payments (USER_FLOWS 6, 7).

export async function confirmAgreementAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(confirmInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => confirmAgreement(actor, id, parsed.data.warningsExplained), { notice: "agreements.confirmed" }, parsed.values);
}

export async function setDisputedAction(slug: string, id: string, disputed: boolean): Promise<FormState> {
  const actor = await requireMember(slug);
  return attempt(slug, () => setDisputed(actor, id, disputed), { notice: "common.saved" });
}

// The receipt opens right after the payment (USER_FLOWS 7, step 4).
export async function recordPaymentAction(slug: string, agreementId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(paymentInput, formData);
  if (!parsed.ok) return parsed.state;
  let id: string;
  try {
    ({ id } = await recordPayment(actor, { agreementId, ...parsed.data }));
  } catch (e) {
    return failed(e, parsed.values);
  }
  revalidatePath(`/app/${slug}`, "layout");
  redirect(`/app/${slug}/payments/${id}`);
}

export async function remindAction(slug: string, agreementId: string): Promise<FormState> {
  const actor = await requireMember(slug);
  return attempt(slug, () => remind(actor, agreementId), { notice: "overview.reminded" });
}
