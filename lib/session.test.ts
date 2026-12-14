import { describe, expect, it, beforeAll } from "vitest";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-123";
});

describe("session tokens", () => {
  it("round-trips a signed token", async () => {
    const { signToken, verifyToken } = await import("./token");
    const t = await signToken({ sub: "u1", role: "ADMIN" });
    expect(await verifyToken(t)).toMatchObject({ sub: "u1", role: "ADMIN" });
  });
  it("rejects a tampered or garbage token", async () => {
    const { signToken, verifyToken } = await import("./token");
    const t = await signToken({ sub: "u1", role: "USER" });
    const [h, , s] = t.split(".");
    const forged = `${h}.${Buffer.from(JSON.stringify({ sub: "u1", role: "ADMIN" })).toString("base64url")}.${s}`;
    expect(await verifyToken(forged)).toBeNull();
    expect(await verifyToken("garbage")).toBeNull();
  });
});
