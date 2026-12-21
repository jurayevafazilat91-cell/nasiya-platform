import { beforeAll, describe, expect, it } from "vitest";
import { createBranch, listBranches, renameBranch, setBranchActive } from "@/server/services/branches";
import { createRole, deleteRole, listRoles, updateRole } from "@/server/services/roles";
import { createStaff, listStaff, resetStaffPassword, setStaffActive, updateStaffAccess } from "@/server/services/staff";
import { createTenantForOwner, getMembership, type Membership, StaffAccountError } from "@/server/services/tenancy";
import { actor, addMember, adminQuery, createTenant, uniqueSlug } from "../helpers";

// PRD section 1 × Phase 2 actions, for every system role and one custom role. Branches and roles
// are store settings (owner only, D-019); staff managers may read them.
const WHO = ["owner", "manager", "seller", "cashier", "warehouse", "custom"] as const;
type Who = (typeof WHO)[number];

const CAN = {
  readSettings: ["owner", "manager", "custom"],
  changeSettings: ["owner"],
} satisfies Record<string, Who[]>;

const denied = (promise: Promise<unknown>) => expect(promise).rejects.toMatchObject({ code: "forbidden" });

let t: Awaited<ReturnType<typeof createTenant>>;
let mainBranchId: string;
let secondBranchId: string;
const as = {} as Record<Who, Membership>;

beforeAll(async () => {
  t = await createTenant();
  // This suite adds more staff than the default plan allows; plan limits have their own test.
  await adminQuery("insert into tenant_subscriptions (tenant_id, plan_key, status) values ($1, 'business', 'active')", [t.tenantId]);
  as.owner = await actor(t.userId, t.slug);
  secondBranchId = (await createBranch(as.owner, "Second")).id;
  [{ id: mainBranchId }] = await adminQuery<{ id: string }>("select id from branches where tenant_id = $1 and name = 'Main'", [t.tenantId]);
  const custom = await createRole(as.owner, { name: "Shift lead", permissions: ["staff.manage", "customer.create"] });
  const [{ key: customKey }] = await adminQuery<{ key: string }>("select key from roles where id = $1", [custom.id]);
  for (const who of WHO.filter((w) => w !== "owner")) {
    const userId = await addMember(t.tenantId, [who === "custom" ? customKey : who]);
    as[who] = await actor(userId, t.slug);
  }
});

describe.each(WHO)("as %s", (who) => {
  const may = (action: keyof typeof CAN) => (CAN[action] as readonly Who[]).includes(who);

  it(`${may("readSettings") ? "reads" : "cannot read"} branches and roles`, async () => {
    if (may("readSettings")) {
      expect((await listBranches(as[who])).map((b) => b.id)).toEqual(expect.arrayContaining([mainBranchId, secondBranchId]));
      expect((await listRoles(as[who])).length).toBeGreaterThanOrEqual(6);
    } else {
      await denied(listBranches(as[who]));
      await denied(listRoles(as[who]));
    }
  });

  it(`${may("changeSettings") ? "creates, renames and deactivates" : "cannot change"} branches`, async () => {
    if (may("changeSettings")) {
      const { id } = await createBranch(as[who], `New ${who}`);
      await renameBranch(as[who], id, `Renamed ${who}`);
      await setBranchActive(as[who], id, false);
      expect(await adminQuery("select name, is_active from branches where id = $1", [id])).toEqual([{ name: `Renamed ${who}`, is_active: false }]);
    } else {
      await denied(createBranch(as[who], `New ${who}`));
      await denied(renameBranch(as[who], secondBranchId, `Renamed ${who}`));
      await denied(setBranchActive(as[who], secondBranchId, false));
      expect(await adminQuery("select name, is_active from branches where id = $1", [secondBranchId])).toEqual([{ name: "Second", is_active: true }]);
    }
  });

  it(`${may("changeSettings") ? "creates, edits and deletes" : "cannot change"} custom roles`, async () => {
    if (may("changeSettings")) {
      const { id } = await createRole(as[who], { name: `Role ${who}`, permissions: ["report.view"] });
      await updateRole(as[who], id, { name: `Role ${who} 2`, permissions: ["report.view", "sale.create"] });
      expect(await adminQuery("select permission from role_permissions where role_id = $1 order by 1", [id])).toEqual([
        { permission: "report.view" },
        { permission: "sale.create" },
      ]);
      await deleteRole(as[who], id);
      expect(await adminQuery("select id from roles where id = $1", [id])).toEqual([]);
    } else {
      await denied(createRole(as[who], { name: `Role ${who}`, permissions: ["store.settings"] }));
      const [{ id }] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and name = 'Shift lead'", [t.tenantId]);
      await denied(updateRole(as[who], id, { name: "Escalated", permissions: ["store.settings"] }));
      await denied(deleteRole(as[who], id));
    }
  });
});

describe("custom roles", () => {
  it("grant their stored permissions on the next request, and only those", async () => {
    expect([...as.custom.permissions].sort()).toEqual(["customer.create", "staff.manage"]);
    const [{ id }] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and name = 'Shift lead'", [t.tenantId]);
    await updateRole(as.owner, id, { name: "Shift lead", permissions: ["staff.manage", "customer.create", "report.view"] });
    const fresh = await actor(as.custom.userId, t.slug);
    expect(fresh.permissions.has("report.view")).toBe(true);
    expect(fresh.permissions.has("store.settings")).toBe(false);
    await updateRole(as.owner, id, { name: "Shift lead", permissions: ["staff.manage", "customer.create"] });
  });

  it("cannot be deleted while assigned, and system roles cannot be edited", async () => {
    const [shift] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and name = 'Shift lead'", [t.tenantId]);
    await expect(deleteRole(as.owner, shift.id)).rejects.toMatchObject({ code: "roleInUse" });
    const [owner] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and key = 'owner'", [t.tenantId]);
    await expect(updateRole(as.owner, owner.id, { name: "Owner", permissions: ["sale.create"] })).rejects.toMatchObject({ code: "systemRole" });
    await expect(deleteRole(as.owner, owner.id)).rejects.toMatchObject({ code: "systemRole" });
  });
});

describe("branches", () => {
  it("shows a branch-scoped manager only their branches", async () => {
    const scoped = await actor(await addMember(t.tenantId, ["manager"], [secondBranchId]), t.slug);
    expect((await listBranches(scoped)).map((b) => b.id)).toEqual([secondBranchId]);
  });

  it("rejects a duplicate name and keeps the last active branch", async () => {
    await expect(createBranch(as.owner, "Main")).rejects.toMatchObject({ code: "branchNameTaken" });
    await expect(renameBranch(as.owner, secondBranchId, "Main")).rejects.toMatchObject({ code: "branchNameTaken" });
    const solo = await createTenant();
    const soloOwner = await actor(solo.userId, solo.slug);
    const [{ id }] = await listBranches(soloOwner);
    await expect(setBranchActive(soloOwner, id, false)).rejects.toMatchObject({ code: "lastBranch" });
  });

  it("audits every change in the tenant's chain", async () => {
    const { id } = await createBranch(as.owner, "Audited");
    await renameBranch(as.owner, id, "Audited 2");
    await setBranchActive(as.owner, id, false);
    await setBranchActive(as.owner, id, true);
    expect(
      await adminQuery("select action, actor_user_id, diff from audit_logs where tenant_id = $1 and object_id = $2 order by chain_seq", [t.tenantId, id]),
    ).toEqual([
      { action: "branch.create", actor_user_id: t.userId, diff: { name: "Audited" } },
      { action: "branch.rename", actor_user_id: t.userId, diff: { from: "Audited", to: "Audited 2" } },
      { action: "branch.deactivate", actor_user_id: t.userId, diff: null },
      { action: "branch.activate", actor_user_id: t.userId, diff: null },
    ]);
  });
});

describe("another tenant", () => {
  it("cannot see or change this tenant's branches and roles by id", async () => {
    const other = await createTenant();
    const intruder = await actor(other.userId, other.slug);
    expect((await listBranches(intruder)).map((b) => b.id)).not.toContain(secondBranchId);
    await expect(renameBranch(intruder, secondBranchId, "Hijacked")).rejects.toMatchObject({ code: "notFound" });
    await expect(setBranchActive(intruder, secondBranchId, false)).rejects.toMatchObject({ code: "notFound" });
    const [shift] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and name = 'Shift lead'", [t.tenantId]);
    await expect(updateRole(intruder, shift.id, { name: "Hijacked", permissions: ["store.settings"] })).rejects.toMatchObject({ code: "notFound" });
    await expect(deleteRole(intruder, shift.id)).rejects.toMatchObject({ code: "notFound" });
    expect((await listRoles(intruder)).map((r) => r.id)).not.toContain(shift.id);
  });
});

// ---- Staff (PRD section 1: staff.manage = owner and manager; manager only in own branches, never owners)

let phoneSeq = 0;
const nextPhone = () => `99890${String(1_000_000 + phoneSeq++).slice(-7)}`;
const PASSWORD = "temporary-pass-1";

async function roleId(key: string) {
  const [{ id }] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and key = $2", [t.tenantId, key]);
  return id;
}
const newStaff = async (by: Membership, roleKeys: string[], branchIds: string[] = []) =>
  createStaff(by, {
    name: "Synthetic Staff",
    phone: nextPhone(),
    password: PASSWORD,
    roleIds: await Promise.all(roleKeys.map(roleId)),
    branchIds,
  });

const STAFF_CAN: Record<Who, boolean> = { owner: true, manager: true, seller: false, cashier: false, warehouse: false, custom: false };

describe.each(WHO)("staff as %s", (who) => {
  it(`${STAFF_CAN[who] ? "adds and manages" : "cannot add or manage"} a seller`, async () => {
    if (STAFF_CAN[who]) {
      const { membershipId } = await newStaff(as[who], ["seller"]);
      await updateStaffAccess(as[who], membershipId, { roleIds: [await roleId("cashier")], branchIds: [secondBranchId] });
      await resetStaffPassword(as[who], membershipId, "another-temp-pass");
      await setStaffActive(as[who], membershipId, false);
      expect(await adminQuery("select status, must_change_password from memberships where id = $1", [membershipId])).toEqual([
        { status: "suspended", must_change_password: true },
      ]);
    } else {
      // The custom role has staff.manage but not the seller's permissions, so it may not grant them.
      await expect(newStaff(as[who], ["seller"])).rejects.toMatchObject({ code: "forbidden" });
      const { membershipId } = await newStaff(as.owner, ["seller"]);
      const sellerRole = await roleId("seller");
      for (const attempt of [
        () => updateStaffAccess(as[who], membershipId, { roleIds: [sellerRole], branchIds: [] }),
        () => resetStaffPassword(as[who], membershipId, "another-temp-pass"),
        () => setStaffActive(as[who], membershipId, false),
      ]) {
        await expect(attempt()).rejects.toMatchObject({ code: "forbidden" });
      }
    }
  });

  it("cannot act on an owner or on themself", async () => {
    const owner = as.owner;
    const targets = who === "owner" ? [owner.membershipId] : [owner.membershipId, as[who].membershipId];
    for (const membershipId of targets) {
      await expect(setStaffActive(as[who], membershipId, false)).rejects.toMatchObject({ code: "forbidden" });
      await expect(resetStaffPassword(as[who], membershipId, "another-temp-pass")).rejects.toMatchObject({ code: "forbidden" });
      await expect(
        updateStaffAccess(as[who], membershipId, { roleIds: [await roleId("seller")], branchIds: [] }),
      ).rejects.toMatchObject({ code: "forbidden" });
    }
  });
});

describe("manager limits", () => {
  let scoped: Membership;
  beforeAll(async () => {
    scoped = await actor(await addMember(t.tenantId, ["manager"], [secondBranchId]), t.slug);
  });

  it("a manager cannot grant the owner role", async () => {
    await expect(newStaff(as.manager, ["owner"])).rejects.toMatchObject({ code: "forbidden" });
    const { membershipId } = await newStaff(as.manager, ["seller"]);
    await expect(
      updateStaffAccess(as.manager, membershipId, { roleIds: [await roleId("owner")], branchIds: [] }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("a branch manager adds staff only to their own branches", async () => {
    await expect(newStaff(scoped, ["seller"])).rejects.toMatchObject({ code: "forbidden" }); // all branches
    await expect(newStaff(scoped, ["seller"], [mainBranchId])).rejects.toMatchObject({ code: "forbidden" });
    await expect(newStaff(scoped, ["seller"], [mainBranchId, secondBranchId])).rejects.toMatchObject({ code: "forbidden" });
    const { membershipId } = await newStaff(scoped, ["seller"], [secondBranchId]);
    await resetStaffPassword(scoped, membershipId, "another-temp-pass");
    await expect(
      updateStaffAccess(scoped, membershipId, { roleIds: [await roleId("seller")], branchIds: [mainBranchId] }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("a branch manager cannot manage staff of other branches or of all branches", async () => {
    const everywhere = await newStaff(as.owner, ["seller"]);
    const inMain = await newStaff(as.owner, ["seller"], [mainBranchId]);
    for (const { membershipId } of [everywhere, inMain]) {
      await expect(setStaffActive(scoped, membershipId, false)).rejects.toMatchObject({ code: "forbidden" });
    }
    const visible = (await listStaff(scoped)).filter((m) => m.canManage).map((m) => m.membershipId);
    expect(visible).not.toContain(everywhere.membershipId);
    expect(visible).not.toContain(inMain.membershipId);
    expect(visible).not.toContain(as.owner.membershipId);
  });

  it("a custom role with staff.manage grants only roles within its own permissions", async () => {
    const greeter = await createRole(as.owner, { name: "Greeter", permissions: ["customer.create"] });
    const [{ key }] = await adminQuery<{ key: string }>("select key from roles where id = $1", [greeter.id]);
    const { membershipId } = await newStaff(as.custom, [key]);
    await setStaffActive(as.custom, membershipId, false);
    await setStaffActive(as.custom, membershipId, true);
    await expect(newStaff(as.custom, ["cashier"])).rejects.toMatchObject({ code: "forbidden" });
  });

  it("an owner may not reset another owner's email account", async () => {
    const coOwner = await actor(await addMember(t.tenantId, ["owner"]), t.slug);
    await expect(resetStaffPassword(as.owner, coOwner.membershipId, "another-temp-pass")).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("staff accounts", () => {
  it("are created with a hashed temporary password that must be changed, and audited without it", async () => {
    const phone = nextPhone();
    const { membershipId, userId } = await createStaff(as.owner, {
      name: "Synthetic Seller",
      phone,
      password: PASSWORD,
      roleIds: [await roleId("seller")],
      branchIds: [secondBranchId],
    });
    expect(await adminQuery("select username, email from auth_user where id = $1", [userId])).toEqual([
      { username: `${t.slug}.${phone}`, email: `${userId}@staff.invalid` },
    ]);
    const [acct] = await adminQuery<{ password: string; provider_id: string }>("select password, provider_id from auth_account where user_id = $1", [userId]);
    expect(acct.provider_id).toBe("credential");
    expect(acct.password).not.toContain(PASSWORD);
    const member = await actor(userId, t.slug).catch(() => null);
    expect(member?.mustChangePassword).toBe(true);
    expect([...member!.permissions].sort()).toEqual([...as.seller.permissions].sort());
    expect(member!.branchIds).toEqual([secondBranchId]);
    const logs = await adminQuery<{ action: string; diff: unknown }>("select action, diff from audit_logs where object_id = $1", [membershipId]);
    expect(logs).toEqual([{ action: "staff.create", diff: { name: "Synthetic Seller", phone, roles: ["seller"], branchIds: [secondBranchId] } }]);
    expect(JSON.stringify(logs)).not.toContain(PASSWORD);
  });

  it("reject a phone already used in this store, but allow it in another store", async () => {
    const phone = nextPhone();
    const sellerRole = await roleId("seller");
    await createStaff(as.owner, { name: "First", phone, password: PASSWORD, roleIds: [sellerRole], branchIds: [] });
    await expect(
      createStaff(as.owner, { name: "Second", phone, password: PASSWORD, roleIds: [sellerRole], branchIds: [] }),
    ).rejects.toMatchObject({ code: "phoneTaken" });
    const other = await createTenant();
    const otherOwner = await actor(other.userId, other.slug);
    const [{ id: otherSeller }] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and key = 'seller'", [other.tenantId]);
    await createStaff(otherOwner, { name: "Elsewhere", phone, password: PASSWORD, roleIds: [otherSeller], branchIds: [] });
  });

  it("lose their sessions and the store on deactivation, and get them back on activation", async () => {
    const { membershipId, userId } = await newStaff(as.owner, ["seller"]);
    await adminQuery("insert into auth_session (id, expires_at, token, user_id) values ($1, now() + interval '1 day', $1, $2)", [`s-${userId}`, userId]);
    await setStaffActive(as.owner, membershipId, false);
    expect(await adminQuery("select id from auth_session where user_id = $1", [userId])).toEqual([]);
    expect(await getMembership(userId, t.slug)).toBeNull();
    await setStaffActive(as.owner, membershipId, true);
    expect(await getMembership(userId, t.slug)).not.toBeNull();
    expect((await adminQuery<{ action: string }>("select action from audit_logs where object_id = $1 order by chain_seq", [membershipId])).map((r) => r.action)).toEqual([
      "staff.create",
      "staff.deactivate",
      "staff.activate",
    ]);
  });

  it("get a new hash, no sessions and a forced change on password reset", async () => {
    const { membershipId, userId } = await newStaff(as.owner, ["seller"]);
    await adminQuery("update memberships set must_change_password = false where id = $1", [membershipId]);
    const [before] = await adminQuery<{ password: string }>("select password from auth_account where user_id = $1", [userId]);
    await adminQuery("insert into auth_session (id, expires_at, token, user_id) values ($1, now() + interval '1 day', $1, $2)", [`s-${userId}`, userId]);
    await resetStaffPassword(as.owner, membershipId, "brand-new-temp-pass");
    const [after] = await adminQuery<{ password: string }>("select password from auth_account where user_id = $1", [userId]);
    expect(after.password).not.toBe(before.password);
    expect(after.password).not.toContain("brand-new-temp-pass");
    expect(await adminQuery("select id from auth_session where user_id = $1", [userId])).toEqual([]);
    expect(await adminQuery("select must_change_password from memberships where id = $1", [membershipId])).toEqual([{ must_change_password: true }]);
    expect(await adminQuery("select diff from audit_logs where object_id = $1 and action = 'staff.password_reset'", [membershipId])).toEqual([{ diff: null }]);
  });

  it("cannot own a store", async () => {
    const { userId } = await newStaff(as.owner, ["seller"]);
    await expect(
      createTenantForOwner({ userId, storeName: "Side store", slug: uniqueSlug(), branchName: "Main" }),
    ).rejects.toBeInstanceOf(StaffAccountError);
  });

  it("reject ids that are not UUIDs as not found", async () => {
    await expect(setStaffActive(as.owner, "not-a-uuid", false)).rejects.toMatchObject({ code: "notFound" });
    await expect(newStaff(as.owner, ["seller"], ["not-a-uuid"])).rejects.toMatchObject({ code: "notFound" });
  });
});

describe("staff of another tenant", () => {
  it("cannot be listed, managed or given this tenant's roles and branches", async () => {
    const { membershipId } = await newStaff(as.owner, ["seller"]);
    const other = await createTenant();
    const intruder = await actor(other.userId, other.slug);
    expect((await listStaff(intruder)).map((m) => m.membershipId)).not.toContain(membershipId);
    await expect(setStaffActive(intruder, membershipId, false)).rejects.toMatchObject({ code: "notFound" });
    await expect(resetStaffPassword(intruder, membershipId, "hijacked-password")).rejects.toMatchObject({ code: "notFound" });
    await expect(updateStaffAccess(intruder, membershipId, { roleIds: [await roleId("seller")], branchIds: [] })).rejects.toMatchObject({
      code: "notFound",
    });
    await expect(
      createStaff(intruder, { name: "Mixed", phone: nextPhone(), password: PASSWORD, roleIds: [await roleId("seller")], branchIds: [] }),
    ).rejects.toMatchObject({ code: "notFound" });
    const [{ id: theirSeller }] = await adminQuery<{ id: string }>("select id from roles where tenant_id = $1 and key = 'seller'", [other.tenantId]);
    await expect(
      createStaff(intruder, { name: "Mixed", phone: nextPhone(), password: PASSWORD, roleIds: [theirSeller], branchIds: [secondBranchId] }),
    ).rejects.toMatchObject({ code: "notFound" });
    expect(await adminQuery("select status from memberships where id = $1", [membershipId])).toEqual([{ status: "active" }]);
  });
});
