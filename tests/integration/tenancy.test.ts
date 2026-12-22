import { describe, expect, it } from "vitest";
import { auditLogs, branches, memberships, tenants } from "@/db/schema";
import { SELLER } from "@/server/authz/permissions";
import { withContext } from "@/server/db";
import {
  createTenantForOwner,
  getMembership,
  isSlugTaken,
  listMyTenants,
  SlugTakenError,
} from "@/server/services/tenancy";
import { adminQuery, createTenant, createUser, expectPgError, uniqueSlug } from "../helpers";

const countRows = async () =>
  (
    await adminQuery<{ n: number }>(
      `select (select count(*) from tenants) + (select count(*) from branches)
            + (select count(*) from memberships) + (select count(*) from tenant_slugs) as n`,
    )
  )[0].n;

describe("createTenantForOwner (sign-up, PRD A-2)", () => {
  it("creates the tenant, slug, first branch and the creator's membership", async () => {
    const { tenantId, userId, slug } = await createTenant();

    const created = await withContext({ tenantId }, async (tx) => ({
      tenants: await tx.select().from(tenants),
      branches: await tx.select().from(branches),
      memberships: await tx.select().from(memberships),
      audit: await tx.select().from(auditLogs),
    }));
    expect(created.tenants).toMatchObject([{ id: tenantId, name: `Store ${slug}`, status: "active" }]);
    expect(created.branches).toMatchObject([{ name: "Main", isActive: true }]);
    expect(created.memberships).toMatchObject([{ userId, status: "active" }]);
    expect(created.audit).toMatchObject([{ action: "tenant.create", actorUserId: userId, objectId: tenantId }]);
    expect(await isSlugTaken(slug)).toBe(true);
  });

  it("writes nothing when any step fails", async () => {
    const before = await countRows();
    const slug = uniqueSlug();
    // The membership insert fails (no such user) after tenant, slug and branch were inserted.
    await expectPgError(
      createTenantForOwner({ userId: "missing-user", storeName: "Broken", slug, branchName: "Main" }),
      "23503",
    );
    expect(await countRows()).toBe(before);
    expect(await isSlugTaken(slug)).toBe(false);
  });

  it("rejects a slug that is already taken and leaves the first tenant intact", async () => {
    const first = await createTenant();
    const userId = await createUser();
    await expect(
      createTenantForOwner({ userId, storeName: "Copycat", slug: first.slug, branchName: "Main" }),
    ).rejects.toBeInstanceOf(SlugTakenError);
    expect((await getMembership(first.userId, first.slug))?.tenant.name).toBe(`Store ${first.slug}`);
    expect(await listMyTenants(userId)).toEqual([]);
  });
});

describe("memberships", () => {
  it("gives every member the seller role", async () => {
    const { userId, slug, tenantId } = await createTenant();
    const membership = await getMembership(userId, slug);
    expect(membership?.tenant).toMatchObject({ id: tenantId, slug });
    expect(membership?.permissions).toBe(SELLER);
  });

  it("hides tenants the user does not belong to, and unknown slugs", async () => {
    const { slug } = await createTenant();
    const stranger = await createUser();
    expect(await getMembership(stranger, slug)).toBeNull();
    expect(await getMembership(stranger, "no-such-store")).toBeNull();
  });

  // Regression: the owner of one store could open another store's page (found in the browser check).
  it("does not let a member of one tenant into another tenant", async () => {
    const a = await createTenant();
    const b = await createTenant();
    expect(await getMembership(a.userId, b.slug)).toBeNull();
    expect(await getMembership(b.userId, a.slug)).toBeNull();
  });

  it("lists only the user's own active tenants", async () => {
    const mine = await createTenant();
    await createTenant();
    expect(await listMyTenants(mine.userId)).toEqual([
      { id: mine.tenantId, name: `Store ${mine.slug}`, slug: mine.slug },
    ]);

    await adminQuery("update memberships set status = 'suspended' where user_id = $1", [mine.userId]);
    expect(await listMyTenants(mine.userId)).toEqual([]);
    expect(await getMembership(mine.userId, mine.slug)).toBeNull();
  });
});
