"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { cabinetPath, changePinInput, type FormState, newPinInput, openPinInput, parseForm } from "@/lib/validation";
import { changePin, createPin, openWithPin, PIN_COOKIE, resetPin, sendPinReset } from "@/server/auth/pin";
import { requireSession, requireUser } from "@/server/auth/session";

// The seller's code in front of the cabinet (DECISIONS D-052).

// No maxAge: the cookie goes when the browser is closed.
async function enter(token: string, next: unknown): Promise<never> {
  (await cookies()).set(PIN_COOKIE, token, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/" });
  redirect(cabinetPath(next));
}

export async function openAction(next: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const parsed = parseForm(openPinInput, formData);
  if (!parsed.ok) return parsed.state;
  const r = await openWithPin(session, parsed.data.currentPin);
  return "error" in r ? { fieldErrors: { currentPin: r.error } } : enter(r.token, next);
}

export async function createPinAction(next: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const parsed = parseForm(newPinInput, formData);
  if (!parsed.ok) return parsed.state;
  const token = await createPin(session, parsed.data.pin);
  return token ? enter(token, next) : redirect("/lock"); // chosen in the meantime, in another window
}

// In the settings: the cabinet is open, and the code is asked all the same.
export async function changePinAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = parseForm(changePinInput, formData);
  if (!parsed.ok) return parsed.state;
  const error = await changePin(await requireSession(), parsed.data.currentPin, parsed.data.pin);
  return error ? { fieldErrors: { currentPin: error } } : { notice: "pin.changed" };
}

export async function sendPinResetAction(): Promise<FormState> {
  return (await sendPinReset(await requireSession())) ? { notice: "pin.sent" } : { error: "pinLetterSent" };
}

export async function resetPinAction(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(newPinInput, formData);
  if (!parsed.ok) return parsed.state;
  if (typeof token !== "string" || !(await resetPin(token, parsed.data.pin))) return { error: "resetFailed" };
  redirect("/lock");
}
