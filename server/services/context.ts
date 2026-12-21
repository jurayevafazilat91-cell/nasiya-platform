import { auditLogs } from "@/db/schema";
import type { Permission } from "@/server/authz/permissions";
import { type Tx, withContext } from "@/server/db";
import type { Membership } from "@/server/services/tenancy";

// A refused or impossible request. `code` is a message key in the "errors" namespace
// (messages/*.json), so server actions can return it to the form as is.
export class ServiceError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

// Ids reach services from URLs and forms: anything but a UUID is simply not found.
export function requireId(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new ServiceError("notFound");
}

// Services re-check permissions themselves (pages and actions check them first with
// requirePermission), so the rules hold for every caller, tests included.
export function ensure(actor: Membership, ...anyOf: Permission[]) {
  if (!anyOf.some((p) => actor.permissions.has(p))) throw new ServiceError("forbidden");
}

export function inTenant<T>(actor: Membership, fn: (tx: Tx) => Promise<T>) {
  return withContext({ tenantId: actor.tenant.id, userId: actor.userId }, fn);
}

// Same transaction as the change it records. Never put passwords or tokens in `diff`.
export async function audit(
  tx: Tx,
  actor: Membership,
  entry: { action: string; objectType: string; objectId: string; diff?: unknown; branchId?: string },
) {
  await tx.insert(auditLogs).values({ tenantId: actor.tenant.id, actorUserId: actor.userId, ...entry });
}
