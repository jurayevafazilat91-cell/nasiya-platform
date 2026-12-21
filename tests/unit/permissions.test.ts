import { describe, expect, it } from "vitest";
import { PERMISSIONS, permissionsFor, SYSTEM_ROLES } from "@/server/authz/permissions";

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
