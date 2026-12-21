// Permission codes and the system roles from docs/PRD.md section 1. System roles take their
// permissions from this file; custom roles store theirs in role_permissions.
export const PERMISSIONS = [
  "store.settings",
  "billing.manage",
  "staff.manage",
  "product.manage",
  "cost.view",
  "inventory.receive",
  "inventory.adjust",
  "inventory.transfer",
  "customer.create",
  "customer.edit",
  "customer.merge",
  "sale.create",
  "sale.discount",
  "sale.cancel",
  "sale.return",
  "agreement.create",
  "agreement.confirm",
  "agreement.cancel",
  "payment.record",
  "payment.reverse",
  "refund.issue",
  "cash_session.open",
  "cash_session.close",
  "report.view", // cash reports (collections, cash sessions); the cashier's "cash only" in PRD §1
  "report.full", // every report and the store dashboard
  "export.data",
  "audit.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const OWNER_ONLY: readonly Permission[] = ["store.settings", "billing.manage", "export.data", "audit.view"];

// Row conditions in the matrix (manager: own branches, not owners; cashier: cash reports only)
// are enforced where those features are built, not here.
export const SYSTEM_ROLES = {
  owner: PERMISSIONS,
  manager: PERMISSIONS.filter((p) => !OWNER_ONLY.includes(p)),
  seller: ["customer.create", "customer.edit", "sale.create", "agreement.create", "agreement.confirm"],
  cashier: ["customer.create", "customer.edit", "payment.record", "cash_session.open", "cash_session.close", "report.view"],
  warehouse: ["inventory.receive", "inventory.adjust", "inventory.transfer"],
} as const satisfies Record<string, readonly Permission[]>;

export type SystemRole = keyof typeof SYSTEM_ROLES;
export const SYSTEM_ROLE_KEYS = Object.keys(SYSTEM_ROLES) as SystemRole[];

export function isSystemRole(key: string): key is SystemRole {
  return Object.hasOwn(SYSTEM_ROLES, key);
}

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

// System roles by key, plus the role_permissions rows of the member's custom roles.
export function permissionsFor(roleKeys: readonly string[], customPermissions: readonly string[] = []): ReadonlySet<Permission> {
  return new Set([
    ...roleKeys.filter(isSystemRole).flatMap((key) => SYSTEM_ROLES[key]),
    ...customPermissions.filter(isPermission),
  ]);
}

// What the caller may do: their permissions and branch scope (empty = every branch).
export type Actor = {
  userId: string;
  membershipId: string;
  permissions: ReadonlySet<Permission>;
  branchIds: readonly string[];
};

export const hasAll = (granted: ReadonlySet<Permission>, wanted: Iterable<Permission>) =>
  [...wanted].every((p) => granted.has(p));

export const canAccessBranch = (actor: Pick<Actor, "branchIds">, branchId: string) =>
  actor.branchIds.length === 0 || actor.branchIds.includes(branchId);

// A branch scope the actor fully covers. An actor limited to some branches cannot hand out or
// manage the "all branches" scope (an empty list).
export const coversScope = (actor: Pick<Actor, "branchIds">, branchIds: readonly string[]) =>
  actor.branchIds.length === 0 || (branchIds.length > 0 && branchIds.every((id) => actor.branchIds.includes(id)));

// PRD section 1, staff.manage: a manager acts only within their own branches and never on owners.
// Generalised so no custom role can escalate either: the actor may manage a member only if the
// member's permissions are a subset of the actor's (owners have store.settings, managers do not),
// and never themself, so a tenant always keeps an owner.
export function canManageMember(
  actor: Actor,
  target: { userId: string; permissions: ReadonlySet<Permission>; branchIds: readonly string[] },
) {
  return (
    actor.permissions.has("staff.manage") &&
    target.userId !== actor.userId &&
    hasAll(actor.permissions, target.permissions) &&
    coversScope(actor, target.branchIds)
  );
}

// The same rules for what a member is given: roles and branches the actor could manage afterwards.
export const canAssign = (actor: Actor, permissions: ReadonlySet<Permission>, branchIds: readonly string[]) =>
  actor.permissions.has("staff.manage") && hasAll(actor.permissions, permissions) && coversScope(actor, branchIds);
