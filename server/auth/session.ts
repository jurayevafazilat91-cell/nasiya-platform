import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/server/auth/auth";
import { getMembership } from "@/server/services/tenancy";

// Data access layer: every page and action checks access itself (not the layout), per the
// Next.js authentication guide. cache() dedupes the lookups within one request.
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

// The signed-in user's active membership in the tenant at /app/{slug}: the one rule for every store
// page and server action (DECISIONS D-029). A tenant the user does not belong to looks exactly like
// one that does not exist.
export const requireMember = cache(async (slug: string) => {
  const user = await requireUser();
  const membership = await getMembership(user.id, slug);
  if (!membership) notFound();
  return { user, ...membership };
});
