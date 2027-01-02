import { describe, expect, it } from "vitest";
import { pack, unpack } from "@/lib/wire";
import { plural } from "../../mobile/src/lib/plural-rules";

describe("the mobile app", () => {
  it("counts like the browser, for a phone whose engine has no plural rules", () => {
    for (const locale of ["uz", "ru"]) {
      const rules = new Intl.PluralRules(locale);
      for (let n = 0; n <= 1200; n++) expect(`${n} ${plural(locale, n)}`).toBe(`${n} ${rules.select(n)}`);
    }
  });

  it("gets sums and instants from the site as they were", () => {
    const answer = { sum: 9_007_199_254_740_993n, at: new Date("2027-01-02T20:25:00Z"), list: [{ none: null, text: "$n" }], zero: 0n };
    expect(unpack(pack(answer))).toEqual(answer);
  });
});
