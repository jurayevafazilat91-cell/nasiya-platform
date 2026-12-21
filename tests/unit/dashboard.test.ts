import { describe, expect, it } from "vitest";
import { greetingKey, initials, roleShares } from "@/lib/dashboard";

describe("greetingKey", () => {
  it("uses Tashkent time, not the server's", () => {
    expect(greetingKey(new Date("2026-12-21T03:00:00Z"))).toBe("morning"); // 08:00 in Tashkent
    expect(greetingKey(new Date("2026-12-21T08:00:00Z"))).toBe("afternoon"); // 13:00
    expect(greetingKey(new Date("2026-12-21T13:00:00Z"))).toBe("evening"); // 18:00
    expect(greetingKey(new Date("2026-12-21T20:00:00Z"))).toBe("night"); // 01:00
  });
});

describe("roleShares", () => {
  it("returns the top roles with their share of all members", () => {
    expect(
      roleShares([
        { label: "A", members: 3 },
        { label: "B", members: 1 },
        { label: "C", members: 0 },
      ]),
    ).toEqual([
      { label: "A", members: 3, percent: 75 },
      { label: "B", members: 1, percent: 25 },
    ]);
  });

  it("keeps at most `top` roles but counts everyone in the percentages", () => {
    const shares = roleShares(["A", "B", "C", "D"].map((label) => ({ label, members: 1 })), 3);
    expect(shares.map((s) => s.percent)).toEqual([25, 25, 25]);
  });

  it("is empty when nobody holds a role", () => {
    expect(roleShares([])).toEqual([]);
    expect(roleShares([{ label: "A", members: 0 }])).toEqual([]);
  });
});

describe("initials", () => {
  it("takes the first letters of the first two words", () => {
    expect(initials("ali valiyev")).toBe("AV");
    expect(initials("Шерзод")).toBe("Ш");
    expect(initials("  ")).toBe("?");
  });
});
