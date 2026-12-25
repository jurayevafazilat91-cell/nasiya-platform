import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { auth } from "@/server/auth/auth";
import { createTenantForOwner, getMembership } from "@/server/services/tenancy";
import { adminQuery, uniqueSlug } from "../helpers";

describe("Better Auth on our schema", () => {
  const email = `owner-${randomUUID()}@example.test`;
  const password = "correct-horse-battery";

  it("signs up an owner who can then own a new tenant", async () => {
    const { user } = await auth.api.signUpEmail({ body: { name: "Synthetic Owner", email, password } });
    const slug = uniqueSlug();
    await createTenantForOwner({ userId: user.id, storeName: "Synthetic Store", slug });
    expect((await getMembership(user.id, slug))?.tenant.slug).toBe(slug);
    // Only a hash is stored.
    const [account] = await adminQuery<{ password: string }>("select password from auth_account where user_id = $1", [user.id]);
    expect(account.password).not.toContain(password);
  });

  it("audits failed and successful sign-ins without a tenant", async () => {
    await expect(auth.api.signInEmail({ body: { email, password: "wrong-password-123" } })).rejects.toThrow();
    const { user } = await auth.api.signInEmail({ body: { email, password } });

    const events = await adminQuery<{ action: string; actor_user_id: string | null; tenant_id: string | null }>(
      "select action, actor_user_id, tenant_id from audit_logs where action like 'auth.sign_in%' order by id desc limit 2",
    );
    expect(events).toEqual([
      { action: "auth.sign_in", actor_user_id: user.id, tenant_id: null },
      { action: "auth.sign_in_failed", actor_user_id: null, tenant_id: null },
    ]);
  });

  it("lets one client ask for only a few letters an hour", async () => {
    const ask = () =>
      auth.handler(
        new Request("http://localhost:3000/api/auth/request-password-reset", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-forwarded-for": "203.0.113.9" },
          body: JSON.stringify({ email: "nobody@example.test", redirectTo: "/reset-password" }),
        }),
      );
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await ask()).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it("rate-limits sign-in over HTTP: 3 attempts per 10 seconds per client", async () => {
    const attempt = (ip: string) =>
      auth.handler(
        new Request("http://localhost:3000/api/auth/sign-in/email", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-forwarded-for": ip },
          body: JSON.stringify({ email, password: "wrong-password-123" }),
        }),
      );
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await attempt("203.0.113.7")).status);
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
    // Another client is not affected.
    expect((await attempt("203.0.113.8")).status).toBe(401);
    // Counters live in the database, so they hold across server instances.
    expect(await adminQuery("select key from auth_rate_limit where key like '%203.0.113.7%'")).toHaveLength(1);
  });
});
