import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/server/auth/auth";
import { canAccessBranch, type Permission } from "@/server/authz/permissions";
import { getMembership } from "@/server/services/tenancy";

// Data access layer: every page and action checks access itself (not the layout), per the
// Next.js authentication guide. cache() dedupes the lookups within one request.
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

// The signed-in user's active membership in the tenant at /app/{slug}. A tenant the user does not
// belong to looks exactly like one that does not exist.
export const requireMember = cache(async (slug: string) => {
  const user = await requireUser();
  const membership = await getMembership(user.id, slug);
  if (!membership) notFound();
  // A temporary password set by the owner/manager must be replaced before any store page opens.
  if (membership.mustChangePassword) redirect("/change-password");
  // PRD P-2: a suspended store keeps its data but opens no pages until the platform restores it.
  if (membership.tenant.status === "suspended") redirect("/suspended");
  return { user, ...membership };
});

export type Member = Awaited<ReturnType<typeof requireMember>>;

// Every store page and server action calls this (not the layout). A missing permission or branch
// looks like a missing page, as for another tenant: 404 rather than 403 (forbidden() is still
// experimental in Next 16, DECISIONS D-019).
export async function requirePermission(slug: string, permission: Permission, branchId?: string) {
  const member = await requireMember(slug);
  if (!member.permissions.has(permission) || (branchId && !canAccessBranch(member, branchId))) notFound();
  return member;
}

// Pages several roles open (lists, documents): any one of the permissions will do. The service
// re-checks and narrows (branch scope, own rows) on its own.
export async function requireAny(slug: string, ...permissions: Permission[]) {
  const member = await requireMember(slug);
  if (!permissions.some((p) => member.permissions.has(p))) notFound();
  return member;
}
