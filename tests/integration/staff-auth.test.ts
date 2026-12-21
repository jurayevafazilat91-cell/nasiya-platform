import { beforeAll, describe, expect, it } from "vitest";
import { auth } from "@/server/auth/auth";
import { createStaff } from "@/server/services/staff";
import { actor, adminQuery, createTenant } from "../helpers";

// Staff sign-in by store + phone (DECISIONS D-018) through the HTTP handler that serves
// /api/auth/*, where Better Auth's rate limiter and origin check run (D-015).
const PASSWORD = "temporary-pass-1";
let ipSeq = 10;
const nextIp = () => `198.51.100.${ipSeq++}`;

function post(path: string, body: unknown, { ip = nextIp(), cookie }: { ip?: string; cookie?: string } = {}) {
  return auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": ip,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}
const sessionCookie = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => c.includes("session_token="))!;

let username: string;
let userId: string;
let membershipId: string;

beforeAll(async () => {
  const t = await createTenant();
  const owner = await actor(t.userId, t.slug);
  const [{ id: seller }] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and key = 'seller'", [t.tenantId]);
  ({ userId, membershipId } = await createStaff(owner, { name: "Synthetic Seller", phone: "998901112233", password: PASSWORD, roleIds: [seller], branchIds: [] }));
  username = `${t.slug}.998901112233`;
});

describe("staff sign-in over HTTP", () => {
  it("signs in with store + phone + password and audits it", async () => {
    const res = await post("/sign-in/username", { username, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(sessionCookie(res)).toBeDefined();
    expect(await adminQuery("select action from audit_logs where actor_user_id = $1 and action = 'auth.sign_in'", [userId])).toHaveLength(1);
  });

  it("is rate-limited: 3 attempts per 10 seconds per client", async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await post("/sign-in/username", { username, password: "wrong-password-1" }, { ip })).status);
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
    expect((await post("/sign-in/username", { username, password: "wrong-password-1" })).status).toBe(401);
  });

  it("gives one answer for an unknown store or phone and a wrong password", async () => {
    expect((await post("/sign-in/username", { username: "no-such-store.998901112233", password: PASSWORD })).status).toBe(401);
    expect((await post("/sign-in/username", { username, password: "wrong-password-1" })).status).toBe(401);
  });

  it("clears the forced change only after a successful password change", async () => {
    const cookie = sessionCookie(await post("/sign-in/username", { username, password: PASSWORD }));
    const flag = async () =>
      (await adminQuery<{ must_change_password: boolean }>("select must_change_password from memberships where id = $1", [membershipId]))[0]
        .must_change_password;
    expect(await flag()).toBe(true);

    const wrong = await post("/change-password", { currentPassword: "wrong-password-1", newPassword: "my-own-password-1" }, { cookie });
    expect(wrong.status).toBe(400);
    expect(await flag()).toBe(true);

    const ok = await post("/change-password", { currentPassword: PASSWORD, newPassword: "my-own-password-1", revokeOtherSessions: true }, { cookie });
    expect(ok.status).toBe(200);
    expect(await flag()).toBe(false);
    expect((await post("/sign-in/username", { username, password: "my-own-password-1" })).status).toBe(200);
  });
});

describe("usernames are set by the store only", () => {
  it("rejects a username on public sign-up", async () => {
    const res = await post("/sign-up/email", {
      name: "Squatter",
      email: `squatter-${Date.now()}@example.test`,
      password: "long-enough-pass",
      username: "someone-else.998909998877",
    });
    expect(res.status).toBe(400);
    expect(await adminQuery("select id from auth_user where username = 'someone-else.998909998877'")).toEqual([]);
  });

  it("rejects a username change through update-user", async () => {
    const cookie = sessionCookie(await post("/sign-in/username", { username, password: "my-own-password-1" }));
    expect((await post("/update-user", { username: "other-store.998901112233" }, { cookie })).status).toBe(400);
    expect(await adminQuery("select username from auth_user where id = $1", [userId])).toEqual([{ username }]);
  });

  it("does not offer a username availability check", async () => {
    expect((await post("/is-username-available", { username })).status).toBe(404);
  });
});
