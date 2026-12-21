import { describe, expect, it } from "vitest";
import { parseForm, signUpInput, slug } from "@/lib/validation";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};

describe("slug", () => {
  it("normalises case and spaces", () => {
    expect(slug.parse("  Texno-Market1 ")).toBe("texno-market1");
  });

  it.each(["ab", "a".repeat(41), "my store", "do'kon", "магазин", "a_b"])("rejects %j", (value) => {
    expect(slug.safeParse(value).success).toBe(false);
  });
});

describe("parseForm", () => {
  const valid = {
    name: "Synthetic Owner",
    email: "Owner@Example.test",
    password: "long-enough-pass",
    storeName: "Synthetic Store",
    slug: "synthetic-store",
  };

  it("returns normalised data", () => {
    const result = parseForm(signUpInput, form(valid));
    expect(result.ok && result.data.email).toBe("owner@example.test");
  });

  it("reports one error per field and never echoes the password", () => {
    const result = parseForm(signUpInput, form({ ...valid, email: "not-an-email", password: "short", slug: "x" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.fieldErrors).toEqual({ email: "email", password: "password", slug: "slug" });
    expect(result.state.values).not.toHaveProperty("password");
    expect(result.state.values.email).toBe("not-an-email");
  });
});
