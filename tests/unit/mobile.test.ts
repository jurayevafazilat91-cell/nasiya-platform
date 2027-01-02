import { describe, expect, it } from "vitest";
import { dateRange } from "@/lib/validation";
import { fitPeriod } from "@/lib/dates";
import { pack, unpack } from "@/lib/wire";
import { plural } from "../../mobile/src/lib/plural-rules";

describe("the mobile app", () => {
  it("counts like the browser, for a phone whose engine has no plural rules", () => {
    for (const locale of ["uz", "ru"]) {
      const rules = new Intl.PluralRules(locale);
      for (let n = 0; n <= 1200; n++) expect(`${n} ${plural(locale, n)}`).toBe(`${n} ${rules.select(n)}`);
    }
  });

  it("asks for no period that the site refuses", () => {
    const today = "2028-03-01";
    const days = ["2026-06-15", "2027-02-28", "2027-03-01", "2027-12-31", "2028-02-29", "2028-03-01"];
    for (const from of days)
      for (const to of days)
        for (const chosen of ["from", "to"] as const) {
          const period = fitPeriod(from, to, chosen);
          expect(period[chosen]).toBe(chosen === "from" ? from : to);
          expect(dateRange(period, today)).toEqual(period);
        }
  });

  it("gets sums and instants from the site as they were", () => {
    const answer = { sum: 9_007_199_254_740_993n, at: new Date("2027-01-02T20:25:00Z"), list: [{ none: null, text: "$n" }], zero: 0n };
    expect(unpack(pack(answer))).toEqual(answer);
  });
});
