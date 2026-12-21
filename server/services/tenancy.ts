import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  auditLogs,
  branches,
  membershipBranches,
  membershipRoles,
  memberships,
  rolePermissions,
  roles,
  tenantSlugs,
  tenants,
  user,
} from "@/db/schema";
import { permissionsFor, SYSTEM_ROLE_KEYS } from "@/server/authz/permissions";
import { db, pgError, withContext } from "@/server/db";

export class SlugTakenError extends Error {
  constructor() {
    super("slug taken");
  }
}

// A staff account belongs to one store and cannot own one (DECISIONS D-018).
export class StaffAccountError extends Error {
  constructor() {
    super("staff accounts cannot own a store");
  }
}

export async function isSlugTaken(slug: string) {
  const rows = await db.select({ slug: tenantSlugs.slug }).from(tenantSlugs).where(eq(tenantSlugs.slug, slug)).limit(1);
  return rows.length > 0;
}

// PRD A-2: tenant, slug, first branch, system roles and the owner membership, all or nothing.
export async function createTenantForOwner(input: {
  userId: string;
  storeName: string;
  slug: string;
  branchName: string;
}) {
  const [owner] = await db.select({ username: user.username }).from(user).where(eq(user.id, input.userId));
  if (owner?.username) throw new StaffAccountError();
  const tenantId = randomUUID();
  try {
    await withContext({ tenantId, userId: input.userId }, async (tx) => {
      await tx.insert(tenants).values({ id: tenantId, name: input.storeName });
      await tx.insert(tenantSlugs).values({ slug: input.slug, tenantId });
      await tx.insert(branches).values({ tenantId, name: input.branchName });
      const roleRows = await tx
        .insert(roles)
        .values(SYSTEM_ROLE_KEYS.map((key) => ({ tenantId, key, name: key, isSystem: true })))
        .returning({ id: roles.id, key: roles.key });
      const [membership] = await tx
        .insert(memberships)
        .values({ tenantId, userId: input.userId })
        .returning({ id: memberships.id });
      const ownerRole = roleRows.find((r) => r.key === "owner")!;
      await tx.insert(membershipRoles).values({ tenantId, membershipId: membership.id, roleId: ownerRole.id });
      await tx.insert(auditLogs).values({
        tenantId,
        actorUserId: input.userId,
        action: "tenant.create",
        objectType: "tenant",
        objectId: tenantId,
        diff: { name: input.storeName, slug: input.slug, branch: input.branchName },
      });
    });
  } catch (e) {
    const pg = pgError(e);
    if (pg?.code === "23505" && pg.constraint === "tenant_slugs_pkey") throw new SlugTakenError();
    throw e;
  }
  return { tenantId, slug: input.slug };
}

// Tenants the user is an active member of (RLS policy member_of), for choosing where to go.
export function listMyTenants(userId: string) {
  return withContext({ userId }, (tx) =>
    tx
      .select({ id: tenants.id, name: tenants.name, slug: tenantSlugs.slug })
      .from(tenants)
      .innerJoin(tenantSlugs, eq(tenantSlugs.tenantId, tenants.id))
      .orderBy(tenants.createdAt),
  );
}

// After the user replaced a temporary password (Better Auth /change-password succeeded).
export async function clearMustChangePassword(userId: string) {
  const mine = await withContext({ userId }, (tx) =>
    tx.select({ tenantId: memberships.tenantId }).from(memberships).where(eq(memberships.mustChangePassword, true)),
  );
  for (const { tenantId } of mine) {
    await withContext({ tenantId, userId }, (tx) =>
      tx.update(memberships).set({ mustChangePassword: false }).where(eq(memberships.userId, userId)),
    );
  }
}

export type Membership = NonNullable<Awaited<ReturnType<typeof getMembership>>>;

// The user's active membership in the tenant behind `slug`, or null (unknown slug or not a member).
export async function getMembership(userId: string, slug: string) {
  const [entry] = await db.select().from(tenantSlugs).where(eq(tenantSlugs.slug, slug)).limit(1);
  if (!entry) return null;
  return withContext({ tenantId: entry.tenantId, userId }, async (tx) => {
    const [membership] = await tx
      .select({ id: memberships.id, mustChangePassword: memberships.mustChangePassword })
      .from(memberships)
      .where(
        and(eq(memberships.tenantId, entry.tenantId), eq(memberships.userId, userId), eq(memberships.status, "active")),
      );
    if (!membership) return null;
    const [tenant] = await tx
      .select({ id: tenants.id, name: tenants.name, status: tenants.status })
      .from(tenants)
      .where(eq(tenants.id, entry.tenantId));
    const roleRows = await tx
      .select({ key: roles.key })
      .from(membershipRoles)
      .innerJoin(roles, eq(roles.id, membershipRoles.roleId))
      .where(eq(membershipRoles.membershipId, membership.id));
    const customRows = await tx
      .select({ permission: rolePermissions.permission })
      .from(membershipRoles)
      .innerJoin(rolePermissions, eq(rolePermissions.roleId, membershipRoles.roleId))
      .where(eq(membershipRoles.membershipId, membership.id));
    const branchRows = await tx
      .select({ branchId: membershipBranches.branchId })
      .from(membershipBranches)
      .where(eq(membershipBranches.membershipId, membership.id));
    const roleKeys = roleRows.map((r) => r.key);
    return {
      tenant: { ...tenant, slug },
      userId,
      membershipId: membership.id,
      mustChangePassword: membership.mustChangePassword,
      roles: roleKeys,
      permissions: permissionsFor(roleKeys, customRows.map((r) => r.permission)),
      branchIds: branchRows.map((r) => r.branchId),
    };
  });
}
