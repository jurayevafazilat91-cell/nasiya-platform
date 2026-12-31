"use server";

import { assistantFacts } from "@/lib/assistant";
import { requireMember } from "@/server/auth/session";
import { dueCalendar } from "@/server/services/reports";
import { getStoreSettings } from "@/server/services/settings";

// Asked for when the assistant is opened, not with every page of the store.
export async function factsAction(slug: string) {
  const actor = await requireMember(slug);
  const [{ agreements, today }, { card }] = await Promise.all([dueCalendar(actor), getStoreSettings(actor)]);
  return assistantFacts(agreements, today, actor.tenant.name, card);
}
