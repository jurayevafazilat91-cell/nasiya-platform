import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { auth } from "@/server/auth/auth";

const visitor = vi.hoisted(() => ({ cookie: "" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie: visitor.cookie }) }));
vi.mock("next-intl/server", () => ({ getRequestConfig: (config: unknown) => config, getTranslations: async () => (key: string) => key }));

// Where the landing page sends the visitor; null when it is shown.
const sentTo = (cookie: string) => {
  visitor.cookie = cookie;
  return Home().then(
    () => null,
    (e: { digest?: string }) => e.digest?.split(";")[2] ?? Promise.reject(e),
  );
};

describe("the landing page", () => {
  it("opens the cabinet only for a session that is alive on the server", async () => {
    const response = await auth.api.signUpEmail({
      body: { name: "Synthetic Owner", email: `home-${randomUUID()}@example.test`, password: "correct-horse-battery" },
      asResponse: true,
    });
    const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

    expect(await sentTo("")).toBeNull();
    expect(await sentTo(cookie)).toBe("/app");
    expect(await sentTo(cookie.replace(/=.{8}/, "=forged00"))).toBeNull();

    // A cookie left in the browser after sign-out must not lead into a redirect loop.
    await auth.api.signOut({ headers: new Headers({ cookie }) });
    expect(await sentTo(cookie)).toBeNull();
  });
});
