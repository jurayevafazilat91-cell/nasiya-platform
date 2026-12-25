import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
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
    for (let i = 0; i < 11; i++) statuses.push((await ask()).status);
    expect(statuses).toEqual([...Array(10).fill(200), 429]);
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

describe("sign-in with Google", () => {
  afterEach(() => vi.unstubAllGlobals());

  const site = "http://localhost:3000";
  const cookies = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const users = (email: string) => adminQuery<{ id: string }>("select id from auth_user where email = $1", [email]);

  // The whole way round, with the test answering in Google's place.
  let client = 20; // a new one each time: three starts in ten seconds is the limit
  async function comeBackAs(email: string) {
    const ip = `203.0.113.${client++}`;
    const start = await auth.handler(
      new Request(`${site}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: site, "x-forwarded-for": ip },
        body: JSON.stringify({ provider: "google", callbackURL: "/app", errorCallbackURL: "/sign-in" }),
      }),
    );
    const google = new URL(((await start.json()) as { url: string }).url);
    expect(google.searchParams.get("redirect_uri")).toBe(`${site}/api/auth/callback/google`);

    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: "https://accounts.google.com", aud: "test-client", sub: `google-${email}`, email, email_verified: true, name: "Synthetic Seller", iat: now, exp: now + 3600 };
    vi.stubGlobal("fetch", async () => Response.json({ access_token: "secret-access", token_type: "Bearer", expires_in: 3600, id_token: `${part({ alg: "RS256" })}.${part(claims)}.c2ln` }));
    return auth.handler(
      new Request(`${site}/api/auth/callback/google?code=code&state=${google.searchParams.get("state")}`, { headers: { cookie: cookies(start), "x-forwarded-for": ip } }),
    );
  }

  it("opens an account at the first visit, finds it at the second and keeps no tokens", async () => {
    const email = `google-${randomUUID()}@example.test`;
    for (let visit = 0; visit < 2; visit++) {
      const back = await comeBackAs(email);
      expect(back.headers.get("location")).toMatch(/\/app$/);
      expect(cookies(back)).toContain("session_token=");
    }
    const [user, ...others] = await users(email);
    expect(others).toEqual([]);
    expect(await adminQuery("select provider_id, access_token, refresh_token, id_token from auth_account where user_id = $1", [user.id])).toEqual([
      { provider_id: "google", access_token: null, refresh_token: null, id_token: null },
    ]);
    expect(await adminQuery("select action from audit_logs where actor_user_id = $1", [user.id])).toEqual([{ action: "auth.sign_in" }, { action: "auth.sign_in" }]);
  });

  it("joins an existing account only after its email was confirmed", async () => {
    const email = `both-${randomUUID()}@example.test`;
    const { user } = await auth.api.signUpEmail({ body: { name: "Synthetic Owner", email, password: "correct-horse-battery" } });
    const refused = await comeBackAs(email);
    expect(refused.headers.get("location")).toContain("/sign-in?error=account_not_linked");
    expect(cookies(refused)).not.toContain("session_token=");

    await adminQuery("update auth_user set email_verified = true where id = $1", [user.id]);
    expect((await comeBackAs(email)).headers.get("location")).toMatch(/\/app$/);
    expect(await adminQuery("select provider_id from auth_account where user_id = $1 order by 1", [user.id])).toEqual([{ provider_id: "credential" }, { provider_id: "google" }]);
  });

  it("lets somebody who came with Google set a password by the letter", async () => {
    const email = `later-${randomUUID()}@example.test`;
    await comeBackAs(email);
    const { internalAdapter } = await auth.$context;
    const [user] = await users(email);
    await internalAdapter.createVerificationValue({ identifier: "reset-password:synthetic-token", value: user.id, expiresAt: new Date(Date.now() + 60_000) });
    await auth.api.resetPassword({ body: { token: "synthetic-token", newPassword: "correct-horse-battery" } });
    expect((await auth.api.signInEmail({ body: { email, password: "correct-horse-battery" } })).user.id).toBe(user.id);
  });
});
