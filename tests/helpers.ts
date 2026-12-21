import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { expect } from "vitest";
import { inArray } from "drizzle-orm";
import { membershipBranches, membershipRoles, memberships, roles, user } from "@/db/schema";
import { db, pgError, withContext } from "@/server/db";
import { createTenantForOwner, getMembership } from "@/server/services/tenancy";

// Synthetic users only (example.test is a reserved domain).
export async function createUser() {
  const id = randomUUID();
  await db.insert(user).values({ id, name: "Test Owner", email: `owner-${id}@example.test`, emailVerified: true });
  return id;
}

let counter = 0;
export const uniqueSlug = () => `t-${Date.now().toString(36)}-${counter++}`;

export async function createTenant() {
  const userId = await createUser();
  const slug = uniqueSlug();
  const { tenantId } = await createTenantForOwner({ userId, storeName: `Store ${slug}`, slug, branchName: "Main" });
  return { userId, tenantId, slug };
}

// A member with the given roles (by key) and branch scope (none = all branches), added directly.
export async function addMember(tenantId: string, roleKeys: string[], branchIds: string[] = []) {
  const userId = await createUser();
  await withContext({ tenantId }, async (tx) => {
    const [membership] = await tx.insert(memberships).values({ tenantId, userId }).returning({ id: memberships.id });
    const roleRows = await tx.select({ id: roles.id }).from(roles).where(inArray(roles.key, roleKeys));
    expect(roleRows).toHaveLength(roleKeys.length);
    await tx.insert(membershipRoles).values(roleRows.map((r) => ({ tenantId, membershipId: membership.id, roleId: r.id })));
    if (branchIds.length) {
      await tx.insert(membershipBranches).values(branchIds.map((branchId) => ({ tenantId, membershipId: membership.id, branchId })));
    }
  });
  return userId;
}

// The membership a page or action would act with.
export async function actor(userId: string, slug: string) {
  const membership = await getMembership(userId, slug);
  expect(membership).not.toBeNull();
  return membership!;
}

// Superuser connection that ignores RLS: only for checking what really is in the database.
export async function adminQuery<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
  const client = new Client({ connectionString: process.env.TEST_ADMIN_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

// 42501 insufficient privilege / RLS violation, 23503 foreign key, 23505 unique.
export async function expectPgError(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, `expected Postgres error ${code}`).toBeDefined();
  expect(pgError(error)?.code).toBe(code);
}
