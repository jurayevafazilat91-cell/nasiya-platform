"use server";

import { revalidatePath } from "next/cache";
import { cashCloseInput, cashOpenInput, type FormState, parseForm } from "@/lib/validation";
import { attempt, failed } from "@/server/actions";
import { requirePermission } from "@/server/auth/session";
import { closeSession, openSession } from "@/server/services/cash";

// Cash sessions (PRD G-2, G-8; USER_FLOWS 12).

export async function openSessionAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "cash_session.open");
  const parsed = parseForm(cashOpenInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => openSession(actor, parsed.data), { notice: "cash.openedNotice" }, parsed.values);
}

export async function closeSessionAction(slug: string, sessionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "cash_session.close");
  const parsed = parseForm(cashCloseInput, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const r = await closeSession(actor, sessionId, parsed.data.counted, parsed.data.note);
    revalidatePath(`/app/${slug}`, "layout");
    // The amount of a difference shows in the sessions table; the notice says whether it balanced.
    return { notice: r.difference === 0n ? "cash.closedEven" : "cash.closedDifference" };
  } catch (e) {
    return failed(e, parsed.values);
  }
}
