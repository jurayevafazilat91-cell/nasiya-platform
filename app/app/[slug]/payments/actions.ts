"use server";

import { type FormState, parseForm, reasonInput, reconcileInput } from "@/lib/validation";
import { attempt } from "@/server/actions";
import { requirePermission } from "@/server/auth/session";
import { reversePayment, setReconciled } from "@/server/services/payments";

// Payment reversal (PRD F-6) and bank reconciliation (F-7).

export async function reversePaymentAction(slug: string, paymentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "payment.reverse");
  const parsed = parseForm(reasonInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => reversePayment(actor, paymentId, parsed.data.reason), { notice: "payments.reversedNotice" }, parsed.values);
}

export async function reconcileAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "payment.reverse");
  const parsed = parseForm(reconcileInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => setReconciled(actor, parsed.data.paymentIds, parsed.data.statementRef, true), { notice: "payments.reconciledNotice" });
}
