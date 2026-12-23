import { describe, expect, it } from "vitest";
import { auditLogs, memberships, tenants } from "@/db/schema";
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
      `select (select count(*) from tenants) + (select count(*) from memberships) + (select count(*) from tenant_slugs) as n`,
    )
  )[0].n;

describe("createTenantForOwner (sign-up, PRD A-2)", () => {
  it("creates the tenant, slug and the creator's membership", async () => {
    const { tenantId, userId, slug } = await createTenant();

    const created = await withContext({ tenantId }, async (tx) => ({
      tenants: await tx.select().from(tenants),
      memberships: await tx.select().from(memberships),
      audit: await tx.select().from(auditLogs),
    }));
    expect(created.tenants).toMatchObject([{ id: tenantId, name: `Store ${slug}` }]);
    expect(created.memberships).toMatchObject([{ userId, status: "active" }]);
    expect(created.audit).toMatchObject([{ action: "tenant.create", actorUserId: userId, objectId: tenantId }]);
    expect(await isSlugTaken(slug)).toBe(true);
  });

  it("writes nothing when any step fails", async () => {
    const before = await countRows();
    const slug = uniqueSlug();
    // The membership insert fails (no such user) after tenant and slug were inserted.
    await expectPgError(
      createTenantForOwner({ userId: "missing-user", storeName: "Broken", slug }),
      "23503",
    );
    expect(await countRows()).toBe(before);
    expect(await isSlugTaken(slug)).toBe(false);
  });

  it("rejects a slug that is already taken and leaves the first tenant intact", async () => {
    const first = await createTenant();
    const userId = await createUser();
    await expect(
      createTenantForOwner({ userId, storeName: "Copycat", slug: first.slug }),
    ).rejects.toBeInstanceOf(SlugTakenError);
    expect((await getMembership(first.userId, first.slug))?.tenant.name).toBe(`Store ${first.slug}`);
    expect(await listMyTenants(userId)).toEqual([]);
  });
});

describe("memberships", () => {
  it("gives the store one seller: a second active member is refused, a removed one gets nothing", async () => {
    const { userId, slug, tenantId } = await createTenant();
    expect(await getMembership(userId, slug)).toEqual({ tenant: { id: tenantId, name: `Store ${slug}`, slug }, userId });
    const second = await createUser();
    await expectPgError(
      withContext({ tenantId }, (tx) => tx.insert(memberships).values({ tenantId, userId: second })),
      "23505",
    );
    await withContext({ tenantId }, (tx) => tx.insert(memberships).values({ tenantId, userId: second, status: "removed" }));
    expect(await getMembership(second, slug)).toBeNull();
    expect(await listMyTenants(second)).toEqual([]);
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
