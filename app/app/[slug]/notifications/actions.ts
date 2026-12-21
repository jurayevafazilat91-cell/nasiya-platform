"use server";

import type { FormState } from "@/lib/validation";
import { attempt } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { markAllRead } from "@/server/services/notifications";

export async function markAllReadAction(slug: string): Promise<FormState> {
  const actor = await requireMember(slug);
  return attempt(slug, () => markAllRead(actor), {});
}
