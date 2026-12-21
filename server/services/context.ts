import { eq, getTableName, inArray, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { auditLogs, branches, counters } from "@/db/schema";
import { canAccessBranch, type Permission } from "@/server/authz/permissions";
import { pgError, type Tx, withContext } from "@/server/db";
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

// Per-tenant document number (sale, agreement, payment…), taken inside the document's transaction.
export async function nextNumber(tx: Tx, tenantId: string, kind: string): Promise<number> {
  const [row] = await tx
    .insert(counters)
    .values({ tenantId, kind, value: 1 })
    .onConflictDoUpdate({ target: [counters.tenantId, counters.kind], set: { value: sql`${counters.value} + 1` } })
    .returning({ value: counters.value });
  return row.value;
}

// A column of the outer query inside a correlated subquery. Drizzle prints the columns of a
// single-table select without their table, and "id" would then bind to the subquery's own table.
export const outer = (column: AnyPgColumn) => sql.raw(`"${getTableName(column.table)}"."${column.name}"`);

// Rows of the actor's branches only (no branch scope = every branch).
export const inScope = (actor: Membership, column: AnyPgColumn) => (actor.branchIds.length ? inArray(column, actor.branchIds) : undefined);

export function ensureBranchAccess(actor: Membership, branchId: string) {
  if (!canAccessBranch(actor, branchId)) throw new ServiceError("notFound");
}

// A branch the actor may work in and that is open for business.
export async function usableBranch(tx: Tx, actor: Membership, branchId: string) {
  requireId(branchId);
  ensureBranchAccess(actor, branchId);
  const [branch] = await tx.select().from(branches).where(eq(branches.id, branchId));
  if (!branch) throw new ServiceError("notFound");
  if (!branch.isActive) throw new ServiceError("branchInactive");
  return branch;
}

// Serialises requests that share an idempotency key, so a retried sale or payment waits for the
// first attempt and then finds its result instead of doing the work twice (FI-8).
export async function lockKey(tx: Tx, ...parts: string[]) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${parts.join(":")}, 0))`);
}

// Maps the database's own invariant checks to user messages; anything else is rethrown.
export function mapPgError(e: unknown, codes: Record<string, string>): never {
  const constraint = pgError(e)?.constraint;
  if (constraint && codes[constraint]) throw new ServiceError(codes[constraint]);
  throw e;
}
