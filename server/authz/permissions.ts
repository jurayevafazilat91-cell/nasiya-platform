// Permission codes from docs/PRD.md section 1. There is one role, the seller, and it holds every
// permission (D-027); the codes stay so each action still names what it needs.
export const PERMISSIONS = [
  "store.settings",
  "billing.manage",
  "staff.manage",
  "product.manage",
  "cost.view",
  "customer.create",
  "customer.edit",
  "customer.merge",
  "sale.create",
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
  "report.view", // cash reports (collections, cash sessions)
  "report.full", // every report and the store dashboard
  "export.data",
  "audit.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const SELLER: ReadonlySet<Permission> = new Set(PERMISSIONS);

// What the caller may do: their permissions and branch scope (empty = every branch).
export type Actor = {
  userId: string;
  membershipId: string;
  permissions: ReadonlySet<Permission>;
  branchIds: readonly string[];
};

export const canAccessBranch = (actor: Pick<Actor, "branchIds">, branchId: string) =>
  actor.branchIds.length === 0 || actor.branchIds.includes(branchId);

// A branch scope the actor fully covers. An actor limited to some branches cannot hand out or
// manage the "all branches" scope (an empty list).
export const coversScope = (actor: Pick<Actor, "branchIds">, branchIds: readonly string[]) =>
  actor.branchIds.length === 0 || (branchIds.length > 0 && branchIds.every((id) => actor.branchIds.includes(id)));

// Sellers manage each other within their own branches, never themself. The account that opened the
// store signs in by email and has no staff username: nobody can lock it out of its own store.
export const canManageMember = (actor: Actor, target: { userId: string; username: string | null; branchIds: readonly string[] }) =>
  actor.permissions.has("staff.manage") && target.userId !== actor.userId && target.username !== null && coversScope(actor, target.branchIds);

// The branches a member is given must be ones the actor could manage afterwards.
export const canAssign = (actor: Actor, branchIds: readonly string[]) => actor.permissions.has("staff.manage") && coversScope(actor, branchIds);
