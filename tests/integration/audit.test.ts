import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLogs } from "@/db/schema";
import { db, withContext } from "@/server/db";
import { adminQuery, createTenant, expectPgError } from "../helpers";

type ChainRow = { chain_seq: number; prev_hash: string | null; hash: string; recomputed: string; expected_prev: string | null };
const CHAIN_SQL = `select chain_seq::int, prev_hash, hash, audit_row_hash(a) as recomputed,
                          lag(hash) over (order by chain_seq) as expected_prev
                   from audit_logs a where tenant_id = $1 order by chain_seq`;

let a: Awaited<ReturnType<typeof createTenant>>;

beforeAll(async () => {
  a = await createTenant(); // writes tenant.create as the first entry of the chain
  await withContext({ tenantId: a.tenantId, userId: a.userId }, async (tx) => {
    for (const action of ["test.one", "test.two", "test.three"]) {
      await tx.insert(auditLogs).values({ tenantId: a.tenantId, actorUserId: a.userId, action, objectType: "test", diff: { action } });
    }
  });
});

describe("audit log", () => {
  it("is append-only for the app", async () => {
    await expectPgError(
      withContext({ tenantId: a.tenantId }, (tx) => tx.update(auditLogs).set({ action: "edited" })),
      "42501",
    );
    await expectPgError(
      withContext({ tenantId: a.tenantId }, (tx) => tx.delete(auditLogs)),
      "42501",
    );
    await expectPgError(db.execute(sql`select * from audit_chain_heads`), "42501");
  });

  it("links every row to the previous one with a verifiable hash", async () => {
    const rows = await adminQuery<ChainRow>(CHAIN_SQL, [a.tenantId]);
    expect(rows.map((r) => r.chain_seq)).toEqual([1, 2, 3, 4]);
    expect(rows[0].prev_hash).toBeNull();
    for (const row of rows) {
      expect(row.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(row.hash).toBe(row.recomputed);
      expect(row.prev_hash).toBe(row.expected_prev);
    }
  });

  it("starts a separate chain for each tenant", async () => {
    const other = await createTenant();
    expect(await adminQuery<ChainRow>(CHAIN_SQL, [other.tenantId])).toMatchObject([{ chain_seq: 1, prev_hash: null }]);
  });

  it("exposes tampering done outside the app", async () => {
    const other = await createTenant();
    await adminQuery("update audit_logs set diff = '{\"name\": \"forged\"}' where tenant_id = $1", [other.tenantId]);
    const [row] = await adminQuery<ChainRow>(CHAIN_SQL, [other.tenantId]);
    expect(row.hash).not.toBe(row.recomputed);
  });

  it("accepts platform events (no tenant) that no tenant can read", async () => {
    await db.insert(auditLogs).values({ tenantId: null, action: "test.platform", objectType: "test" });
    const seen = await withContext({ tenantId: a.tenantId }, (tx) =>
      tx.select().from(auditLogs).where(eq(auditLogs.action, "test.platform")),
    );
    expect(seen).toEqual([]);
    expect(await adminQuery("select id from audit_logs where action = 'test.platform'")).toHaveLength(1);
  });
});
