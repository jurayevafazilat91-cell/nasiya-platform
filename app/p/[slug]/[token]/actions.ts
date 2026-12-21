"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { type FormState, parseForm, portalCheckInput } from "@/lib/validation";
import { PORTAL_COOKIE, PORTAL_DAYS, verifyPortal } from "@/server/services/portal";

const ERRORS = { invalid: "portalInvalid", locked: "portalLocked", wrongPhone: "portalWrongPhone" } as const;

// The customer proves the link is theirs with the last four digits of their phone (D-005); five
// misses lock the link for 15 minutes.
export async function checkPortalAction(slug: string, token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(portalCheckInput, formData);
  if (!parsed.ok) return parsed.state;
  const r = await verifyPortal(slug, token, parsed.data.last4);
  if (!r.ok) return { error: ERRORS[r.error] };
  (await cookies()).set(PORTAL_COOKIE, r.cookie, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/p/${slug}`,
    maxAge: PORTAL_DAYS * 86_400,
  });
  redirect(`/p/${slug}/${token}`);
}
