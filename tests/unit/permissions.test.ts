import { describe, expect, it } from "vitest";
import { type Actor, canAssign, canManageMember, coversScope, PERMISSIONS, SELLER } from "@/server/authz/permissions";

describe("the seller role (DECISIONS D-027)", () => {
  it("is the only role and holds every permission", () => {
    expect([...SELLER]).toEqual([...PERMISSIONS]);
  });
});

describe("staff.manage row rules (PRD section 1, DECISIONS D-019, D-027)", () => {
  const seller = (branchIds: string[] = []): Actor => ({ userId: "me", membershipId: "mm", permissions: SELLER, branchIds });
  const member = (branchIds: string[] = [], userId = "x", username: string | null = "shop.998901112233") => ({ userId, username, branchIds });

  it("covers a branch scope only when it includes every branch of it", () => {
    expect(coversScope({ branchIds: [] }, [])).toBe(true);
    expect(coversScope({ branchIds: [] }, ["a"])).toBe(true);
    expect(coversScope({ branchIds: ["a"] }, [])).toBe(false); // "all branches" is wider than one
    expect(coversScope({ branchIds: ["a", "b"] }, ["a"])).toBe(true);
    expect(coversScope({ branchIds: ["a"] }, ["a", "b"])).toBe(false);
  });

  it("lets a seller manage staff in their branches but never the store's own account or themself", () => {
    expect(canManageMember(seller(), member())).toBe(true);
    expect(canManageMember(seller(), member([], "creator", null))).toBe(false);
    expect(canManageMember(seller(), member([], "me"))).toBe(false);
    expect(canManageMember(seller(["a"]), member(["a"]))).toBe(true);
    expect(canManageMember(seller(["a"]), member(["b"]))).toBe(false);
    expect(canManageMember(seller(["a"]), member())).toBe(false);
  });

  it("refuses to give branches the actor does not have", () => {
    expect(canAssign(seller(), [])).toBe(true);
    expect(canAssign(seller(["a"]), ["a"])).toBe(true);
    expect(canAssign(seller(["a"]), [])).toBe(false);
    expect(canAssign({ ...seller(), permissions: new Set() }, [])).toBe(false); // no staff.manage
  });
});
