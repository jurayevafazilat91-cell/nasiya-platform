import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { account, branches, membershipBranches, membershipRoles, memberships, session, user } from "@/db/schema";
import { phoneOfUsername, staffUsername } from "@/lib/validation";
import { auth } from "@/server/auth/auth";
import { canAssign, canManageMember, type Permission } from "@/server/authz/permissions";
import { pgError, type Tx } from "@/server/db";
import { audit, ensure, inTenant, requireId, ServiceError } from "@/server/services/context";
import { loadRoles, type RoleInfo } from "@/server/services/roles";
import { ensureWithinLimit } from "@/server/services/settings";
import type { Membership } from "@/server/services/tenancy";

// Staff accounts are per store (DECISIONS D-018); the rules for who may manage whom are
// canManageMember / canAssign (D-019).

export type StaffAccess = { roleIds: string[]; branchIds: string[] };

const union = (roles: RoleInfo[]) => new Set<Permission>(roles.flatMap((r) => r.permissions));

async function loadMembers(tx: Tx, ids?: string[]) {
  const rows = await tx
    .select({
      membershipId: memberships.id,
      userId: memberships.userId,
      status: memberships.status,
      mustChangePassword: memberships.mustChangePassword,
      name: user.name,
      username: user.username,
    })
    .from(memberships)
    .innerJoin(user, eq(user.id, memberships.userId))
    .where(ids ? inArray(memberships.id, ids) : undefined)
    .orderBy(asc(memberships.createdAt));
  if (rows.length === 0) return [];
  const membershipIds = rows.map((r) => r.membershipId);
  // One connection per transaction: queries run one after another.
  const roleLinks = await tx.select().from(membershipRoles).where(inArray(membershipRoles.membershipId, membershipIds));
  const branchLinks = await tx.select().from(membershipBranches).where(inArray(membershipBranches.membershipId, membershipIds));
  const roleList = await loadRoles(tx);
  return rows.map((r) => {
    const roles = roleList.filter((role) => roleLinks.some((l) => l.membershipId === r.membershipId && l.roleId === role.id));
    return {
      ...r,
      phone: r.username ? phoneOfUsername(r.username) : null,
      roles,
      permissions: union(roles),
      branchIds: branchLinks.filter((l) => l.membershipId === r.membershipId).map((l) => l.branchId),
    };
  });
}

export type StaffMember = Awaited<ReturnType<typeof loadMembers>>[number] & { canManage: boolean };

export async function listStaff(actor: Membership): Promise<StaffMember[]> {
  ensure(actor, "staff.manage");
  return inTenant(actor, async (tx) =>
    (await loadMembers(tx)).filter((m) => m.status !== "removed").map((m) => ({ ...m, canManage: canManageMember(actor, m) })),
  );
}

// The member to change, if the actor may manage them.
async function manageable(tx: Tx, actor: Membership, membershipId: string) {
  requireId(membershipId);
  const [target] = await loadMembers(tx, [membershipId]);
  if (!target) throw new ServiceError("notFound");
  if (!canManageMember(actor, target)) throw new ServiceError("forbidden");
  return target;
}

// Roles and branches must exist in this tenant (RLS hides others) and be grantable by the actor.
async function checkAccess(tx: Tx, actor: Membership, access: StaffAccess) {
  [...access.roleIds, ...access.branchIds].forEach(requireId);
  const roles = await loadRoles(tx, access.roleIds);
  const found = await tx.select({ id: branches.id }).from(branches).where(inArray(branches.id, access.branchIds));
  if (roles.length !== new Set(access.roleIds).size || found.length !== new Set(access.branchIds).size) {
    throw new ServiceError("notFound");
  }
  if (!canAssign(actor, union(roles), access.branchIds)) throw new ServiceError("forbidden");
  return roles;
}

async function writeAccess(tx: Tx, tenantId: string, membershipId: string, access: StaffAccess) {
  await tx.delete(membershipRoles).where(eq(membershipRoles.membershipId, membershipId));
  await tx.delete(membershipBranches).where(eq(membershipBranches.membershipId, membershipId));
  await tx.insert(membershipRoles).values([...new Set(access.roleIds)].map((roleId) => ({ tenantId, membershipId, roleId })));
  const branchIds = [...new Set(access.branchIds)];
  if (branchIds.length) {
    await tx.insert(membershipBranches).values(branchIds.map((branchId) => ({ tenantId, membershipId, branchId })));
  }
}

const hashPassword = async (password: string) => (await auth.$context).password.hash(password);

// USER_FLOWS 2: the owner/manager creates the account with a temporary password, which the
// staff member must change at first sign-in.
export async function createStaff(
  actor: Membership,
  input: StaffAccess & { name: string; phone: string; password: string },
) {
  ensure(actor, "staff.manage");
  const hash = await hashPassword(input.password); // slow; outside the transaction
  return inTenant(actor, async (tx) => {
    const roles = await checkAccess(tx, actor, input);
    await ensureWithinLimit(tx, "staff");
    const userId = randomUUID();
    try {
      await tx.insert(user).values({
        id: userId,
        name: input.name,
        email: `${userId}@staff.invalid`,
        emailVerified: true,
        username: staffUsername(actor.tenant.slug, input.phone),
      });
    } catch (e) {
      if (pgError(e)?.constraint === "auth_user_username_unique") throw new ServiceError("phoneTaken");
      throw e;
    }
    await tx.insert(account).values({ id: randomUUID(), accountId: userId, providerId: "credential", userId, password: hash });
    const [membership] = await tx
      .insert(memberships)
      .values({ tenantId: actor.tenant.id, userId, mustChangePassword: true })
      .returning({ id: memberships.id });
    await writeAccess(tx, actor.tenant.id, membership.id, input);
    await audit(tx, actor, {
      action: "staff.create",
      objectType: "membership",
      objectId: membership.id,
      diff: { name: input.name, phone: input.phone, roles: roles.map((r) => r.key), branchIds: input.branchIds },
    });
    return { membershipId: membership.id, userId };
  });
}

// Takes effect on the member's next request.
export async function updateStaffAccess(actor: Membership, membershipId: string, access: StaffAccess) {
  ensure(actor, "staff.manage");
  return inTenant(actor, async (tx) => {
    const target = await manageable(tx, actor, membershipId);
    const roles = await checkAccess(tx, actor, access);
    await writeAccess(tx, actor.tenant.id, membershipId, access);
    await audit(tx, actor, {
      action: "staff.update_access",
      objectType: "membership",
      objectId: membershipId,
      diff: {
        from: { roles: target.roles.map((r) => r.key), branchIds: target.branchIds },
        to: { roles: roles.map((r) => r.key), branchIds: access.branchIds },
      },
    });
  });
}

// Only this store's staff accounts: an owner's email account may belong to other stores.
export async function resetStaffPassword(actor: Membership, membershipId: string, password: string) {
  ensure(actor, "staff.manage");
  const hash = await hashPassword(password);
  return inTenant(actor, async (tx) => {
    const target = await manageable(tx, actor, membershipId);
    if (!target.username?.startsWith(`${actor.tenant.slug}.`)) throw new ServiceError("forbidden");
    await tx
      .update(account)
      .set({ password: hash })
      .where(and(eq(account.userId, target.userId), eq(account.providerId, "credential")));
    await tx.delete(session).where(eq(session.userId, target.userId));
    await tx.update(memberships).set({ mustChangePassword: true }).where(eq(memberships.id, membershipId));
    await audit(tx, actor, { action: "staff.password_reset", objectType: "membership", objectId: membershipId });
  });
}

// Deactivation also signs the member out everywhere (USER_FLOWS 2).
export async function setStaffActive(actor: Membership, membershipId: string, active: boolean) {
  ensure(actor, "staff.manage");
  return inTenant(actor, async (tx) => {
    const target = await manageable(tx, actor, membershipId);
    const status = active ? "active" : "suspended";
    if (target.status === status) return;
    if (active) await ensureWithinLimit(tx, "staff");
    await tx.update(memberships).set({ status }).where(eq(memberships.id, membershipId));
    if (!active) await tx.delete(session).where(eq(session.userId, target.userId));
    await audit(tx, actor, {
      action: active ? "staff.activate" : "staff.deactivate",
      objectType: "membership",
      objectId: membershipId,
    });
  });
}
