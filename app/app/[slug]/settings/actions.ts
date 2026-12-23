"use server";

import { type FormState, parseForm, storeSettingsInput } from "@/lib/validation";
import { attempt } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { updateStoreSettings } from "@/server/services/settings";

export async function updateStoreSettingsAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(storeSettingsInput, formData);
  if (!parsed.ok) return parsed.state;
  const { storeName, storePhone, storeAddress, ...rules } = parsed.data;
  return attempt(slug, () => updateStoreSettings(actor, { name: storeName, phone: storePhone, address: storeAddress, ...rules }), { notice: "common.saved" }, parsed.values);
}
