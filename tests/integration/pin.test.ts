import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, POST } from "@/app/api/pin/route";
import { auth } from "@/server/auth/auth";
import { changePin, createPin, lockSession, openWithPin, PIN_COOKIE, pinState, resetPin, sendPinReset } from "@/server/auth/pin";
import { requireMember, requireUser } from "@/server/auth/session";
import { createTenantForOwner } from "@/server/services/tenancy";
import { adminQuery, uniqueSlug } from "../helpers";

const visitor = vi.hoisted(() => ({ cookie: "", mail: [] as { to: string; text: string }[], mailFails: false }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: visitor.cookie }),
  cookies: async () => ({ get: (name: string) => ({ value: visitor.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) }) }),
}));
vi.mock("@/server/adapters/email", () => ({
  sendEmail: async (email: { to: string; text: string }) => {
    if (visitor.mailFails) throw new Error("mailbox down");
    visitor.mail.push(email);
  },
}));

const PIN = "285714";
const OTHER = "Do'kon#7-Ы";
const password = "correct-horse-battery";

// A browser that is signed in: its session and cookie.
async function device(email: string) {
  const r = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return { cookie, session: (await auth.api.getSession({ headers: new Headers({ cookie }) }))! };
}
async function seller() {
  const email = `pin-${randomUUID()}@example.test`;
  await auth.api.signUpEmail({ body: { name: "Synthetic Owner", email, password } });
  return { email, ...(await device(email)) };
}
type Device = Awaited<ReturnType<typeof device>>;

const open = async (d: Device, code = PIN) => {
  const r = await openWithPin(d.session, code);
  return "error" in r ? r.error : r.token;
};
const letter = () => visitor.mail.at(-1)!.text.match(/\/lock\?token=([\w-]+)/)![1];
const sql = (text: string, d: Device) => adminQuery(text, [d.session.user.id]);
// Where a page of the cabinet sends this visitor; null when it opens.
const sentTo = (run: () => Promise<unknown>, cookie: string) => {
  visitor.cookie = cookie;
  return run().then(
    () => null,
    (e: { digest?: string }) => e.digest?.split(";")[2] ?? Promise.reject(e),
  );
};

beforeEach(() => {
  visitor.cookie = "";
  visitor.mail = [];
  visitor.mailFails = false;
});

describe("the code of the cabinet", () => {
  it("lets nobody in without it, signed in or not", async () => {
    const s = await seller();
    const slug = uniqueSlug();
    await createTenantForOwner({ userId: s.session.user.id, storeName: "Synthetic Store", slug });
    expect(await sentTo(requireUser, "")).toBe("/sign-in");
    expect(await sentTo(requireUser, s.cookie)).toBe("/lock"); // no code yet
    const token = (await createPin(s.session, PIN))!;
    expect(await sentTo(() => requireMember(slug), s.cookie)).toBe("/lock");
    expect(await sentTo(() => requireMember(slug), `${s.cookie}; ${PIN_COOKIE}=forged`)).toBe("/lock");
    expect(await sentTo(() => requireMember(slug), `${s.cookie}; ${PIN_COOKIE}=${token}`)).toBeNull();
  });

  it("is chosen once and never stored as it is", async () => {
    const s = await seller();
    expect(await createPin(s.session, PIN)).toBeTruthy();
    expect(await createPin(s.session, OTHER)).toBeNull();
    expect(await open(s, OTHER)).toBe("wrongPin");
    expect(JSON.stringify(await sql("select * from auth_pin where user_id = $1", s))).not.toContain(PIN);
  });

  it("opens one session only, until it is idle for 15 minutes, locked or signed out", async () => {
    const s = await seller();
    const phone = await device(s.email);
    const stranger = await seller();
    await createPin(stranger.session, PIN);
    const token = (await createPin(s.session, PIN))!;
    expect(await pinState(s.session, token)).toBe("open");
    expect(await pinState(s.session, undefined)).toBe("locked"); // the browser was closed
    expect(await pinState(phone.session, token)).toBe("locked");
    expect(await pinState(stranger.session, token)).toBe("locked");

    const ago = (minutes: number) => adminQuery("update auth_unlock set seen_at = now() - make_interval(mins => $2) where session_id = $1", [s.session.session.id, minutes]);
    await ago(14);
    expect(await pinState(s.session, token)).toBe("open");
    const [{ fresh }] = await adminQuery<{ fresh: boolean }>("select seen_at > now() - interval '1 minute' as fresh from auth_unlock where session_id = $1", [s.session.session.id]);
    expect(fresh).toBe(true); // being used keeps it open
    await ago(16);
    expect(await pinState(s.session, token)).toBe("locked");

    const again = await open(s);
    await lockSession(s.session.session.id);
    expect(await pinState(s.session, again)).toBe("locked");

    await open(s);
    await auth.api.signOut({ headers: new Headers({ cookie: s.cookie }) });
    expect(await adminQuery("select 1 from auth_unlock where session_id = $1", [s.session.session.id])).toEqual([]);
  });

  it("allows five guesses, then waits 15 minutes, then a day, even for guesses sent together", async () => {
    const s = await seller();
    await createPin(s.session, PIN);
    const first = await Promise.all(Array.from({ length: 12 }, () => open(s, OTHER)));
    expect(first.filter((r) => r === "wrongPin")).toHaveLength(4);
    expect(await sql("select failed_attempts from auth_pin where user_id = $1", s)).toEqual([{ failed_attempts: 5 }]);
    expect(await open(s)).toBe("pinLocked"); // the right code has to wait as well

    const wait = () => sql("select round(extract(epoch from locked_until - now()) / 60)::int as minutes from auth_pin where user_id = $1", s);
    expect(await wait()).toEqual([{ minutes: 15 }]);
    await sql("update auth_pin set locked_until = now() where user_id = $1", s);
    for (let i = 0; i < 4; i++) expect(await open(s, OTHER)).toBe("wrongPin");
    expect(await open(s, OTHER)).toBe("pinLockedDay");
    expect(await wait()).toEqual([{ minutes: 1440 }]);

    await sql("update auth_pin set locked_until = now() where user_id = $1", s);
    expect(await pinState(s.session, await open(s))).toBe("open");
    expect(await sql("select failed_attempts, locked_until from auth_pin where user_id = $1", s)).toEqual([{ failed_attempts: 0, locked_until: null }]);
    expect(await adminQuery("select 1 from audit_logs where action = 'auth.pin_locked' and actor_user_id = $1", [s.session.user.id])).toHaveLength(2);
  });

  it("is changed only with the current one, and other devices ask for the new one", async () => {
    const s = await seller();
    const phone = await device(s.email);
    const here = (await createPin(s.session, PIN))!;
    const there = await open(phone);
    expect(await changePin(s.session, OTHER, OTHER)).toBe("wrongPin");
    expect(await pinState(phone.session, there)).toBe("open");
    expect(await changePin(s.session, PIN, OTHER)).toBeNull();
    expect(await pinState(s.session, here)).toBe("open");
    expect(await pinState(phone.session, there)).toBe("locked");
    expect(await open(phone)).toBe("wrongPin");
  });

  it("is replaced by a link sent to the account's address: once, within an hour", async () => {
    const s = await seller();
    const token = (await createPin(s.session, PIN))!;
    for (let i = 0; i < 5; i++) await open(s, OTHER);

    visitor.mailFails = true;
    await expect(sendPinReset(s.session)).rejects.toThrow("mailbox down");
    visitor.mailFails = false;
    expect(await sendPinReset(s.session)).toBe(true); // a letter that never left does not make the seller wait
    expect(await sendPinReset(s.session)).toBe(false);
    expect(visitor.mail.map((m) => m.to)).toEqual([s.email]);

    expect(await resetPin("forged", OTHER)).toBe(false);
    await sql("update auth_pin set reset_sent_at = now() - interval '61 minutes' where user_id = $1", s);
    expect(await resetPin(letter(), OTHER)).toBe(false);
    await sendPinReset(s.session);
    expect(await resetPin(letter(), OTHER)).toBe(true);
    expect(await resetPin(letter(), PIN)).toBe(false);
    expect(await pinState(s.session, token)).toBe("locked"); // the letter opens nothing by itself
    expect(await pinState(s.session, await open(s, OTHER))).toBe("open"); // and the wait for the misses is over
  });

  it("tells the page whether the cabinet is still open, and closes it", async () => {
    const s = await seller();
    const token = await createPin(s.session, PIN);
    expect((await POST()).status).toBe(401);
    visitor.cookie = `${s.cookie}; ${PIN_COOKIE}=${token}`;
    expect((await POST()).status).toBe(204);
    await DELETE();
    expect((await POST()).status).toBe(401);
  });
});

// The lock is only as good as the pages that ask for it.
it("is asked for by every page, action and download of the cabinet", () => {
  const files = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).map((f) => join(dir, f));
  const guard = /require(Member|User)\(|return pay\(|await pay\(/; // pay() of the agreements asks for it itself
  const pages = files("app/app").filter((f) => /(page|route)\.tsx?$/.test(f));
  const actions = files("app/app").filter((f) => /actions\.ts$/.test(f));
  expect(pages.length).toBeGreaterThan(10);
  expect(actions.length).toBeGreaterThan(5);
  const unguarded = [
    ...[...pages, join("app/api/assistant/[slug]/route.ts"), join("app/api/receipt/[slug]/route.ts"), join("app/api/goods/[slug]/route.ts")].filter((f) => !guard.test(readFileSync(f, "utf8"))),
    ...actions.flatMap((f) => readFileSync(f, "utf8").split(/^export async function /m).slice(1).filter((body) => !guard.test(body)).map((body) => `${f} ${body.split("(")[0]}`)),
  ];
  expect(unguarded).toEqual([]);
});
