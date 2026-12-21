import { randomUUID } from "node:crypto";
import { asc, count, eq, inArray } from "drizzle-orm";
import { membershipRoles, rolePermissions, roles } from "@/db/schema";
import { isPermission, isSystemRole, type Permission, SYSTEM_ROLE_KEYS, SYSTEM_ROLES, type SystemRole } from "@/server/authz/permissions";
import type { Tx } from "@/server/db";
import { audit, ensure, inTenant, requireId, ServiceError } from "@/server/services/context";
import type { Membership } from "@/server/services/tenancy";

export type RoleInfo = { id: string; key: string; name: string; isSystem: boolean; permissions: Permission[] };

// Roles with their permissions: system roles from code, custom roles from role_permissions.
export async function loadRoles(tx: Tx, ids?: string[]): Promise<RoleInfo[]> {
  const rows = await tx
    .select({ id: roles.id, key: roles.key, name: roles.name, isSystem: roles.isSystem })
    .from(roles)
    .where(ids ? inArray(roles.id, ids) : undefined)
    .orderBy(asc(roles.createdAt), asc(roles.name));
  const custom = rows.filter((r) => !r.isSystem).map((r) => r.id);
  const grants = custom.length
    ? await tx.select().from(rolePermissions).where(inArray(rolePermissions.roleId, custom))
    : [];
  // System roles in the PRD order, then custom roles by creation.
  const rank = (r: { isSystem: boolean; key: string }) => (r.isSystem ? SYSTEM_ROLE_KEYS.indexOf(r.key as SystemRole) : SYSTEM_ROLE_KEYS.length);
  rows.sort((a, b) => rank(a) - rank(b));
  return rows.map((r) => ({
    ...r,
    permissions:
      r.isSystem && isSystemRole(r.key)
        ? [...SYSTEM_ROLES[r.key]]
        : grants.filter((g) => g.roleId === r.id).map((g) => g.permission).filter(isPermission),
  }));
}

// Staff managers read roles to assign them; changing roles is a store setting (owner, D-019).
export async function listRoles(actor: Membership) {
  ensure(actor, "store.settings", "staff.manage");
  return inTenant(actor, async (tx) => {
    const list = await loadRoles(tx);
    const used = await tx
      .select({ roleId: membershipRoles.roleId, members: count() })
      .from(membershipRoles)
      .groupBy(membershipRoles.roleId);
    return list.map((r) => ({ ...r, members: used.find((u) => u.roleId === r.id)?.members ?? 0 }));
  });
}

type RoleInput = { name: string; permissions: Permission[] };

async function customRole(tx: Tx, id: string) {
  const [role] = await loadRoles(tx, [id]);
  if (!role) throw new ServiceError("notFound");
  if (role.isSystem) throw new ServiceError("systemRole");
  return role;
}

export async function createRole(actor: Membership, input: RoleInput) {
  ensure(actor, "store.settings");
  return inTenant(actor, async (tx) => {
    const [role] = await tx
      .insert(roles)
      .values({ tenantId: actor.tenant.id, key: `custom-${randomUUID()}`, name: input.name })
      .returning({ id: roles.id });
    if (input.permissions.length) {
      await tx
        .insert(rolePermissions)
        .values(input.permissions.map((permission) => ({ tenantId: actor.tenant.id, roleId: role.id, permission })));
    }
    await audit(tx, actor, { action: "role.create", objectType: "role", objectId: role.id, diff: input });
    return role;
  });
}

// Takes effect on the members' next request: permissions are read from the database every time.
export async function updateRole(actor: Membership, id: string, input: RoleInput) {
  ensure(actor, "store.settings");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const before = await customRole(tx, id);
    await tx.update(roles).set({ name: input.name }).where(eq(roles.id, id));
    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, id));
    if (input.permissions.length) {
      await tx
        .insert(rolePermissions)
        .values(input.permissions.map((permission) => ({ tenantId: actor.tenant.id, roleId: id, permission })));
    }
    await audit(tx, actor, {
      action: "role.update",
      objectType: "role",
      objectId: id,
      diff: { from: { name: before.name, permissions: before.permissions }, to: input },
    });
  });
}

export async function deleteRole(actor: Membership, id: string) {
  ensure(actor, "store.settings");
  requireId(id);
  return inTenant(actor, async (tx) => {
    const role = await customRole(tx, id);
    const [{ members }] = await tx.select({ members: count() }).from(membershipRoles).where(eq(membershipRoles.roleId, id));
    if (members > 0) throw new ServiceError("roleInUse");
    await tx.delete(roles).where(eq(roles.id, id)); // role_permissions rows cascade
    await audit(tx, actor, { action: "role.delete", objectType: "role", objectId: id, diff: { name: role.name, permissions: role.permissions } });
  });
}
