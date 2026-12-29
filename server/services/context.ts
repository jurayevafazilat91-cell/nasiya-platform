import { getTableName, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { auditLogs, counters } from "@/db/schema";
import { pgError, type Tx, withContext } from "@/server/db";
import type { Membership } from "@/server/services/tenancy";

// A refused or impossible request. `code` is a message key in the "errors" namespace
// (messages/*.json), so server actions can return it to the form as is; `data` is what the form shows with it.
export class ServiceError extends Error {
  constructor(
    readonly code: string,
    readonly data?: unknown,
  ) {
    super(code);
  }
}

// The most rows a list on screen shows; reports and CSV files count everything.
export const LIST_LIMIT = 500;

// Ids reach services from URLs and forms: anything but a UUID is simply not found.
export function requireId(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new ServiceError("notFound");
}

// Every read and write of a store runs in its RLS context (server/db.ts withContext).
export function inTenant<T>(actor: Membership, fn: (tx: Tx) => Promise<T>) {
  return withContext({ tenantId: actor.tenant.id, userId: actor.userId }, fn);
}

// Same transaction as the change it records. Never put passwords or tokens in `diff`.
export async function audit(
  tx: Tx,
  actor: Membership,
  entry: { action: string; objectType: string; objectId: string; diff?: unknown },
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
