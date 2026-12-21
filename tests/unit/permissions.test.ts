import { describe, expect, it } from "vitest";
import {
  type Actor,
  canAssign,
  canManageMember,
  coversScope,
  PERMISSIONS,
  permissionsFor,
  SYSTEM_ROLES,
} from "@/server/authz/permissions";

describe("system roles (PRD section 1)", () => {
  it("gives the owner everything", () => {
    expect(permissionsFor(["owner"]).size).toBe(PERMISSIONS.length);
  });

  it("keeps store settings, billing, export and audit with the owner only", () => {
    for (const role of ["manager", "seller", "cashier", "warehouse"]) {
      const granted = permissionsFor([role]);
      for (const p of ["store.settings", "billing.manage", "export.data", "audit.view"] as const) {
        expect(granted.has(p), `${role} must not have ${p}`).toBe(false);
      }
    }
  });

  it("matches the matrix for front-line roles", () => {
    expect([...permissionsFor(["seller"])].sort()).toEqual(
      ["agreement.confirm", "agreement.create", "customer.create", "customer.edit", "sale.create"].sort(),
    );
    expect(permissionsFor(["cashier"]).has("payment.record")).toBe(true);
    expect(permissionsFor(["cashier"]).has("payment.reverse")).toBe(false);
    expect(permissionsFor(["warehouse"]).has("customer.create")).toBe(false);
    expect(permissionsFor(["manager"]).has("payment.reverse")).toBe(true);
  });

  it("combines roles and ignores unknown ones", () => {
    const granted = permissionsFor(["seller", "warehouse", "no-such-role"]);
    expect(granted.size).toBe(SYSTEM_ROLES.seller.length + SYSTEM_ROLES.warehouse.length);
    expect(permissionsFor([]).size).toBe(0);
  });
});

describe("custom roles", () => {
  it("add stored permissions and ignore codes that no longer exist", () => {
    const granted = permissionsFor(["seller"], ["report.view", "retired.permission"]);
    expect(granted.has("report.view")).toBe(true);
    expect(granted.size).toBe(SYSTEM_ROLES.seller.length + 1);
  });
});

describe("staff.manage row rules (PRD section 1, DECISIONS D-019)", () => {
  const manager = (branchIds: string[] = []): Actor => ({ userId: "m", membershipId: "mm", permissions: permissionsFor(["manager"]), branchIds });
  const member = (role: string, branchIds: string[] = [], userId = "x") => ({ userId, permissions: permissionsFor([role]), branchIds });

  it("covers a branch scope only when it includes every branch of it", () => {
    expect(coversScope({ branchIds: [] }, [])).toBe(true);
    expect(coversScope({ branchIds: [] }, ["a"])).toBe(true);
    expect(coversScope({ branchIds: ["a"] }, [])).toBe(false); // "all branches" is wider than one
    expect(coversScope({ branchIds: ["a", "b"] }, ["a"])).toBe(true);
    expect(coversScope({ branchIds: ["a"] }, ["a", "b"])).toBe(false);
  });

  it("lets a manager manage staff in their branches but never owners or themself", () => {
    expect(canManageMember(manager(), member("seller"))).toBe(true);
    expect(canManageMember(manager(), member("owner"))).toBe(false);
    expect(canManageMember(manager(), member("manager", [], "m"))).toBe(false);
    expect(canManageMember(manager(["a"]), member("seller", ["a"]))).toBe(true);
    expect(canManageMember(manager(["a"]), member("seller", ["b"]))).toBe(false);
    expect(canManageMember(manager(["a"]), member("seller"))).toBe(false);
  });

  it("refuses to grant what the actor does not have", () => {
    expect(canAssign(manager(), permissionsFor(["seller"]), [])).toBe(true);
    expect(canAssign(manager(), permissionsFor(["owner"]), [])).toBe(false);
    expect(canAssign(manager(["a"]), permissionsFor(["seller"]), [])).toBe(false);
    const seller: Actor = { userId: "s", membershipId: "sm", permissions: permissionsFor(["seller"]), branchIds: [] };
    expect(canAssign(seller, new Set(), [])).toBe(false); // no staff.manage
  });
});
