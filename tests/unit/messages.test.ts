import { describe, expect, it } from "vitest";
import ru from "@/messages/ru.json";
import uz from "@/messages/uz.json";

const keys = (obj: object, prefix = ""): string[] =>
  Object.entries(obj).flatMap(([k, v]) => (typeof v === "object" && v ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

describe("messages", () => {
  it("has the same keys in uz and ru", () => {
    expect(keys(uz).sort()).toEqual(keys(ru).sort());
  });

  it("uses the Uzbek letters ʻ and ʼ, not ASCII apostrophes", () => {
    expect(JSON.stringify(uz)).not.toMatch(/[A-Za-z]'[A-Za-z]/);
  });
});
