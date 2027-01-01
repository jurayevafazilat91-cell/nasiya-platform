import { describe, expect, it } from "vitest";
import { cabinetPath, newPinInput, openPinInput, parseForm, signInInput, signUpInput, slug, storeSettingsInput } from "@/lib/validation";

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

describe("the store's card", () => {
  it("is 16 digits with a right check digit, or nothing", () => {
    const { card } = storeSettingsInput.shape;
    expect(card.parse(" 8600 0609 2109 0842 ")).toBe("8600060921090842"); // Payme's published test card
    expect(card.parse("")).toBe("");
    for (const bad of ["8600060921090843", "860006092109084", "8600 0609 2109 0842 03/99", "+998900000001"]) expect(card.safeParse(bad).success).toBe(false);
  });
});

describe("signInInput", () => {
  it("reads the checkbox: unticked sends nothing and means the session ends with the browser", () => {
    const fields = { email: "owner@example.test", password: "x" };
    expect(parseForm(signInInput, form(fields))).toMatchObject({ data: { rememberMe: false } });
    expect(parseForm(signInInput, form({ ...fields, rememberMe: "on" }))).toMatchObject({ data: { rememberMe: true } });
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

describe("the code of the cabinet", () => {
  const choose = (pin: string, pinAgain = pin) => newPinInput.safeParse({ pin, pinAgain }).error?.issues[0].path[0] ?? "ok";
  it("refuses the codes a stranger tries first", () => {
    for (const pin of ["000000", "111111", "121212", "123123", "112233", "123456", "345678", "567890", "654321", "987654", "12345", "1234567", "", " 28571 ", "aaaAAA", "qwerty", "Parol123", "123пароль!", "abcdef", "abc123", "x".repeat(65)]) expect([pin, choose(pin)]).toEqual([pin, "pin"]);
    for (const pin of ["285714", "907316", "100200", "112234", "12345a", "Dokon#7", "ўрик-42", "a b c d", "😀₽@№!", "parolim-7x"]) expect([pin, choose(pin)]).toEqual([pin, "ok"]);
    expect(choose("285714", "285715")).toBe("pinAgain");
    expect(choose("Dokon#7", "dokon#7")).toBe("pinAgain");
  });
  it("is the same code from every keyboard", () => {
    for (const typed of ["Goʻsht-9", "Goʼsht-9", "Go‘sht-9", "Go’sht-9", "Go`sht-9", "Go'sht-9 "]) expect(openPinInput.parse({ currentPin: typed })).toEqual({ currentPin: "Go'sht-9" });
    expect(openPinInput.parse({ currentPin: "й-кодим" })).toEqual(openPinInput.parse({ currentPin: "й-кодим".normalize("NFD") }));
    expect(newPinInput.parse({ pin: "Goʻsht-9", pinAgain: "Go'sht-9" }).pin).toBe("Go'sht-9");
  });
  it("leads only to a page of the cabinet", () => {
    for (const path of ["/app", "/app/my-store", "/app/my-store/agreements/0b9c-1", "/app/my-store/reports?from=2027-01-01&tab=debt"]) expect(cabinetPath(path)).toBe(path);
    for (const path of [undefined, ["/app"], "", "//evil.example", "https://evil.example/app", "/app//evil.example", "/application", "/app/../api", "/app\\evil", "/app/x#y", "/app\n"]) expect(cabinetPath(path)).toBe("/app");
  });
});
