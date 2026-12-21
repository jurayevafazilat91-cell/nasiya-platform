import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import {
  auditLogs,
  branches,
  membershipBranches,
  membershipRoles,
  memberships,
  roles,
  tenantSlugs,
  tenants,
} from "@/db/schema";
import { db, withContext } from "@/server/db";
import { adminQuery, createTenant, expectPgError } from "../helpers";

let a: Awaited<ReturnType<typeof createTenant>>;
let b: Awaited<ReturnType<typeof createTenant>>;

beforeAll(async () => {
  a = await createTenant();
  b = await createTenant();
});

describe("tenant isolation (RLS)", () => {
  it("shows only the current tenant's rows", async () => {
    const both = await adminQuery("select id from branches where tenant_id = any($1)", [[a.tenantId, b.tenantId]]);
    expect(both).toHaveLength(2);

    const seen = await withContext({ tenantId: a.tenantId }, async (tx) => ({
      tenants: await tx.select({ id: tenants.id }).from(tenants),
      branches: await tx.select({ tenantId: branches.tenantId }).from(branches),
      roles: await tx.select({ tenantId: roles.tenantId }).from(roles),
    }));
    expect(seen.tenants).toEqual([{ id: a.tenantId }]);
    expect(seen.branches).toEqual([{ tenantId: a.tenantId }]);
    expect(seen.roles.every((r) => r.tenantId === a.tenantId)).toBe(true);
  });

  it("returns no tenant rows without a context", async () => {
    for (const table of [tenants, branches, memberships, roles, membershipRoles, membershipBranches, auditLogs]) {
      expect(await db.select().from(table)).toEqual([]);
    }
  });

  it("refuses to insert rows for another tenant", async () => {
    await expectPgError(
      withContext({ tenantId: a.tenantId }, (tx) => tx.insert(branches).values({ tenantId: b.tenantId, name: "Intruder" })),
      "42501",
    );
  });

  it("cannot update or delete another tenant's rows", async () => {
    const changed = await withContext({ tenantId: a.tenantId }, async (tx) => ({
      updated: await tx.update(branches).set({ name: "Hijacked" }).where(eq(branches.tenantId, b.tenantId)).returning(),
      deleted: await tx.delete(branches).where(eq(branches.tenantId, b.tenantId)).returning(),
      renamed: await tx.update(tenants).set({ name: "Hijacked" }).where(eq(tenants.id, b.tenantId)).returning(),
    }));
    expect(changed).toEqual({ updated: [], deleted: [], renamed: [] });
    expect(await adminQuery("select name from branches where tenant_id = $1", [b.tenantId])).toEqual([{ name: "Main" }]);
  });

  it("blocks references to another tenant's rows through composite foreign keys", async () => {
    const [bBranch] = await adminQuery<{ id: string }>("select id from branches where tenant_id = $1", [b.tenantId]);
    await expectPgError(
      withContext({ tenantId: a.tenantId }, async (tx) => {
        const [membership] = await tx.select({ id: memberships.id }).from(memberships);
        await tx.insert(membershipBranches).values({ tenantId: a.tenantId, membershipId: membership.id, branchId: bBranch.id });
      }),
      "23503",
    );
  });

  it("does not leak the context to the next user of a pooled connection", async () => {
    // Hold several connections at once so the pool hands out connections that had a context.
    await Promise.all(
      Array.from({ length: 10 }, () =>
        withContext({ tenantId: a.tenantId, userId: a.userId }, (tx) => tx.execute(sql`select pg_sleep(0.05)`)),
      ),
    );
    await expect(
      withContext({ tenantId: a.tenantId }, async () => {
        throw new Error("rolled back");
      }),
    ).rejects.toThrow("rolled back");

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        db.execute<{ tenant: string | null; user: string | null; visible: number }>(
          sql`select current_setting('app.tenant_id', true) as tenant, current_setting('app.user_id', true) as user,
                     (select count(*) from branches)::int as visible`,
        ),
      ),
    );
    for (const { rows } of results) {
      expect(rows[0].tenant || null).toBeNull();
      expect(rows[0].user || null).toBeNull();
      expect(rows[0].visible).toBe(0);
    }
  });

  it("lets anyone read the slug directory but only claim slugs for the current tenant", async () => {
    expect(await db.select().from(tenantSlugs).where(eq(tenantSlugs.slug, b.slug))).toHaveLength(1);
    await expectPgError(
      withContext({ tenantId: a.tenantId }, (tx) => tx.insert(tenantSlugs).values({ slug: "stolen-slug", tenantId: b.tenantId })),
      "42501",
    );
  });

  it("shows one tenant only once a tenant context is set, even to a member of other tenants", async () => {
    const seen = await withContext({ tenantId: b.tenantId, userId: a.userId }, async (tx) => ({
      tenants: await tx.select({ id: tenants.id }).from(tenants),
      memberships: await tx.select({ tenantId: memberships.tenantId }).from(memberships),
    }));
    expect(seen.tenants).toEqual([{ id: b.tenantId }]);
    expect(seen.memberships).toEqual([{ tenantId: b.tenantId }]);
  });

  it("lets a user see only their own memberships before a tenant is chosen", async () => {
    const rows = await withContext({ userId: a.userId }, (tx) => tx.select({ tenantId: memberships.tenantId }).from(memberships));
    expect(rows).toEqual([{ tenantId: a.tenantId }]);
  });
});
