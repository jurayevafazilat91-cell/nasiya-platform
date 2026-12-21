// Permission codes and the system roles from docs/PRD.md section 1. System roles take their
// permissions from this file; custom roles (later) store theirs in role_permissions.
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
  "report.view",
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

// shortcut: system roles only; add role_permissions rows here when custom roles ship (Phase 2).
export function permissionsFor(roleKeys: readonly string[]): ReadonlySet<Permission> {
  return new Set(roleKeys.filter(isSystemRole).flatMap((key) => SYSTEM_ROLES[key]));
}
