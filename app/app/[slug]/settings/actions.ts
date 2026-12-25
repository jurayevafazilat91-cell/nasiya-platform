"use server";

import { botInput, type FormState, parseForm, storeSettingsInput } from "@/lib/validation";
import { attempt } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { ServiceError } from "@/server/services/context";
import { updateStoreSettings } from "@/server/services/settings";
import { connectBot, disconnectBot, issueTelegramLink, unlinkTelegram } from "@/server/services/telegram";

export async function updateStoreSettingsAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(storeSettingsInput, formData);
  if (!parsed.ok) return parsed.state;
  const { storeName, storePhone, storeAddress, ...rules } = parsed.data;
  return attempt(slug, () => updateStoreSettings(actor, { name: storeName, phone: storePhone, address: storeAddress, ...rules }), { notice: "common.saved" }, parsed.values);
}

// The store's Telegram bot (D-035).
export async function connectBotAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireMember(slug);
  const parsed = parseForm(botInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => connectBot(actor, parsed.data.botToken), { notice: "settings.botConnected" });
}

export async function disconnectBotAction(slug: string): Promise<FormState> {
  const actor = await requireMember(slug);
  return attempt(slug, () => disconnectBot(actor), { notice: "settings.botDisconnected" });
}

// The seller's own chat, which gets the daily list.
export async function issueSellerLinkAction(slug: string): Promise<{ path?: string; error?: string }> {
  const actor = await requireMember(slug);
  try {
    return await issueTelegramLink(actor);
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.code };
    throw e;
  }
}

export async function unlinkSellerAction(slug: string): Promise<FormState> {
  const actor = await requireMember(slug);
  return attempt(slug, () => unlinkTelegram(actor), { notice: "settings.botListStopped" });
}
