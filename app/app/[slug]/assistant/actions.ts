"use server";

import { revalidatePath } from "next/cache";
import { assistantFacts } from "@/lib/assistant";
import { goodsInput } from "@/lib/validation";
import { requireMember } from "@/server/auth/session";
import { ServiceError } from "@/server/services/context";
import { addGoods } from "@/server/services/goods";
import { dueCalendar } from "@/server/services/reports";
import { getStoreSettings } from "@/server/services/settings";

// Asked for when the assistant is opened, not with every page of the store.
export async function factsAction(slug: string) {
  const actor = await requireMember(slug);
  const [{ agreements, today }, { card }] = await Promise.all([dueCalendar(actor), getStoreSettings(actor)]);
  return assistantFacts(agreements, today, actor.tenant.name, card);
}

// The goods of a supplier's document, after the seller has looked at them. Sums are strings of digits.
export async function addGoodsAction(slug: string, goods: unknown): Promise<{ added: number; updated: number } | { error: string }> {
  const actor = await requireMember(slug);
  const parsed = goodsInput.safeParse(goods);
  if (!parsed.success) return { error: "badRequest" };
  try {
    const done = await addGoods(actor, parsed.data);
    revalidatePath(`/app/${slug}`, "layout");
    return done;
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.code };
    throw e;
  }
}
