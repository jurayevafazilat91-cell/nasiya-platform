import { describe, expect, it } from "vitest";
import { registerSchema, loginSchema, safeNext } from "./validators";

describe("registerSchema", () => {
  it("accepts valid input and normalizes email", () => {
    const r = registerSchema.safeParse({ name: " Ali Valiyev ", email: " Ali@Mail.UZ ", password: "secret123" });
    expect(r.success && r.data).toEqual({ name: "Ali Valiyev", email: "ali@mail.uz", password: "secret123" });
  });
  it("rejects short password, bad email and short name", () => {
    const r = registerSchema.safeParse({ name: "A", email: "nope", password: "123" });
    expect(r.success).toBe(false);
    const fields = Object.keys(r.error!.flatten().fieldErrors).sort();
    expect(fields).toEqual(["email", "name", "password"]);
  });
});

describe("loginSchema", () => {
  it("requires both fields", () => {
    expect(loginSchema.safeParse({ email: "a@b.uz", password: "" }).success).toBe(false);
  });
});

describe("safeNext", () => {
  it("allows local paths only", () => {
    expect(safeNext("/checkout")).toBe("/checkout");
    expect(safeNext("/account?tab=1")).toBe("/account?tab=1");
    expect(safeNext("//evil.com")).toBe("/account");
    expect(safeNext("https://evil.com")).toBe("/account");
    expect(safeNext("/\\evil.com")).toBe("/account");
    expect(safeNext(null)).toBe("/account");
  });
});
