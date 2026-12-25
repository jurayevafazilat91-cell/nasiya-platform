import "server-only";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import { env } from "@/lib/env";
import { joinPackets } from "@/server/join-packets";

// One pool per process; reused across dev hot reloads.
const globalForDb = globalThis as unknown as { nasiyaPool?: Pool };
const pool = globalForDb.nasiyaPool ?? new Pool({ connectionString: env.DATABASE_URL, max: 10 });
if (env.NODE_ENV !== "production") globalForDb.nasiyaPool = pool;
// A connection the server closes while idle emits "error", which nobody else handles: the pool opens a new one.
if (pool.listenerCount("error") === 0) {
  pool.on("error", (e) => console.warn("Idle database connection closed:", e.message));
  pool.on("connect", (client) => {
    client.on("error", () => {});
    joinPackets((client as unknown as { connection: { stream: Parameters<typeof joinPackets>[0] } }).connection.stream);
  });
}

// Connected as nasiya_app: tenant tables return no rows unless a context is set (withContext).
export const db = drizzle(pool, { schema });
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type DbContext = { tenantId?: string; userId?: string };

// Runs fn in a transaction whose RLS context is the given tenant and/or user. set_config(..., true)
// is transaction-local, so the context ends with the transaction and never leaks to the next
// request that reuses the pooled connection.
export function withContext<T>(ctx: DbContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.tenant_id', ${ctx.tenantId ?? ""}, true), set_config('app.user_id', ${ctx.userId ?? ""}, true)`,
    );
    return fn(tx);
  });
}

// Drizzle wraps driver errors; the Postgres error (code, constraint) is down the cause chain.
export function pgError(e: unknown): { code: string; constraint?: string } | undefined {
  for (let cur: unknown = e; cur instanceof Error; cur = cur.cause) {
    if ("code" in cur && typeof cur.code === "string") return cur as { code: string; constraint?: string };
  }
}
