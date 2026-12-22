import { beforeAll, describe, expect, it } from "vitest";
import { createBranch, listBranches, renameBranch, setBranchActive } from "@/server/services/branches";
import { createStaff, listStaff, resetStaffPassword, setStaffActive, updateStaffAccess } from "@/server/services/staff";
import { createTenantForOwner, getMembership, type Membership, StaffAccountError } from "@/server/services/tenancy";
import { actor, addMember, adminQuery, createTenant, uniqueSlug } from "../helpers";

// One role, the seller (D-027): what still differs between members is their branch scope, and that
// the account which opened the store cannot be locked out of it.

let t: Awaited<ReturnType<typeof createTenant>>;
let mainBranchId: string;
let secondBranchId: string;
let creator: Membership;
let seller: Membership;
let scoped: Membership;

let phoneSeq = 0;
const nextPhone = () => `99890${String(1_000_000 + phoneSeq++).slice(-7)}`;
const PASSWORD = "temporary-pass-1";
const newStaff = (by: Membership, branchIds: string[] = []) => createStaff(by, { name: "Synthetic Staff", phone: nextPhone(), password: PASSWORD, branchIds });

beforeAll(async () => {
  t = await createTenant();
  // This suite adds more staff than the default plan allows; plan limits have their own test.
  await adminQuery("insert into tenant_subscriptions (tenant_id, plan_key, status) values ($1, 'business', 'active')", [t.tenantId]);
  creator = await actor(t.userId, t.slug);
  secondBranchId = (await createBranch(creator, "Second")).id;
  [{ id: mainBranchId }] = await adminQuery<{ id: string }>("select id from branches where tenant_id = $1 and name = 'Main'", [t.tenantId]);
  seller = await actor((await newStaff(creator)).userId, t.slug);
  scoped = await actor((await newStaff(creator, [secondBranchId])).userId, t.slug);
});

describe("branches", () => {
  it("are managed by any seller", async () => {
    expect((await listBranches(seller)).map((b) => b.id)).toEqual(expect.arrayContaining([mainBranchId, secondBranchId]));
    const { id } = await createBranch(seller, "New");
    await renameBranch(seller, id, "Renamed");
    await setBranchActive(seller, id, false);
    expect(await adminQuery("select name, is_active from branches where id = $1", [id])).toEqual([{ name: "Renamed", is_active: false }]);
  });

  it("shows a branch-scoped seller only their branches", async () => {
    expect((await listBranches(scoped)).map((b) => b.id)).toEqual([secondBranchId]);
  });

  it("rejects a duplicate name and keeps the last active branch", async () => {
    await expect(createBranch(creator, "Main")).rejects.toMatchObject({ code: "branchNameTaken" });
    await expect(renameBranch(creator, secondBranchId, "Main")).rejects.toMatchObject({ code: "branchNameTaken" });
    const solo = await createTenant();
    const soloCreator = await actor(solo.userId, solo.slug);
    const [{ id }] = await listBranches(soloCreator);
    await expect(setBranchActive(soloCreator, id, false)).rejects.toMatchObject({ code: "lastBranch" });
  });

  it("audits every change in the tenant's chain", async () => {
    const { id } = await createBranch(creator, "Audited");
    await renameBranch(creator, id, "Audited 2");
    await setBranchActive(creator, id, false);
    await setBranchActive(creator, id, true);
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
  it("cannot see or change this tenant's branches by id", async () => {
    const other = await createTenant();
    const intruder = await actor(other.userId, other.slug);
    expect((await listBranches(intruder)).map((b) => b.id)).not.toContain(secondBranchId);
    await expect(renameBranch(intruder, secondBranchId, "Hijacked")).rejects.toMatchObject({ code: "notFound" });
    await expect(setBranchActive(intruder, secondBranchId, false)).rejects.toMatchObject({ code: "notFound" });
  });
});

describe("staff", () => {
  it("are added and managed by any seller", async () => {
    const { membershipId } = await newStaff(seller);
    await updateStaffAccess(seller, membershipId, { branchIds: [secondBranchId] });
    await resetStaffPassword(seller, membershipId, "another-temp-pass");
    await setStaffActive(seller, membershipId, false);
    expect(await adminQuery("select status, must_change_password from memberships where id = $1", [membershipId])).toEqual([
      { status: "suspended", must_change_password: true },
    ]);
    expect(await adminQuery("select diff from audit_logs where object_id = $1 and action = 'staff.update_access'", [membershipId])).toEqual([
      { diff: { from: { branchIds: [] }, to: { branchIds: [secondBranchId] } } },
    ]);
  });

  it("cannot lock out an email account or act on themself", async () => {
    const partner = await actor(await addMember(t.tenantId), t.slug); // also signs in by email
    for (const [by, target] of [
      [seller, creator],
      [seller, partner],
      [seller, seller],
      [creator, creator],
    ]) {
      await expect(setStaffActive(by, target.membershipId, false)).rejects.toMatchObject({ code: "forbidden" });
      await expect(resetStaffPassword(by, target.membershipId, "another-temp-pass")).rejects.toMatchObject({ code: "forbidden" });
      await expect(updateStaffAccess(by, target.membershipId, { branchIds: [] })).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("of one branch add staff only to their own branches", async () => {
    await expect(newStaff(scoped)).rejects.toMatchObject({ code: "forbidden" }); // all branches
    await expect(newStaff(scoped, [mainBranchId])).rejects.toMatchObject({ code: "forbidden" });
    await expect(newStaff(scoped, [mainBranchId, secondBranchId])).rejects.toMatchObject({ code: "forbidden" });
    const { membershipId } = await newStaff(scoped, [secondBranchId]);
    await resetStaffPassword(scoped, membershipId, "another-temp-pass");
    await expect(updateStaffAccess(scoped, membershipId, { branchIds: [mainBranchId] })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("of one branch cannot manage staff of other branches or of all branches", async () => {
    const everywhere = await newStaff(creator);
    const inMain = await newStaff(creator, [mainBranchId]);
    for (const { membershipId } of [everywhere, inMain]) {
      await expect(setStaffActive(scoped, membershipId, false)).rejects.toMatchObject({ code: "forbidden" });
    }
    const manageable = (await listStaff(scoped)).filter((m) => m.canManage).map((m) => m.membershipId);
    for (const m of [everywhere, inMain, creator]) expect(manageable).not.toContain(m.membershipId);
  });
});

describe("staff accounts", () => {
  it("are created with a hashed temporary password that must be changed, and audited without it", async () => {
    const phone = nextPhone();
    const { membershipId, userId } = await createStaff(creator, { name: "Synthetic Seller", phone, password: PASSWORD, branchIds: [secondBranchId] });
    expect(await adminQuery("select username, email from auth_user where id = $1", [userId])).toEqual([
      { username: `${t.slug}.${phone}`, email: `${userId}@staff.invalid` },
    ]);
    const [acct] = await adminQuery<{ password: string; provider_id: string }>("select password, provider_id from auth_account where user_id = $1", [userId]);
    expect(acct.provider_id).toBe("credential");
    expect(acct.password).not.toContain(PASSWORD);
    const member = await actor(userId, t.slug);
    expect(member.mustChangePassword).toBe(true);
    expect(member.branchIds).toEqual([secondBranchId]);
    const logs = await adminQuery<{ action: string; diff: unknown }>("select action, diff from audit_logs where object_id = $1", [membershipId]);
    expect(logs).toEqual([{ action: "staff.create", diff: { name: "Synthetic Seller", phone, branchIds: [secondBranchId] } }]);
    expect(JSON.stringify(logs)).not.toContain(PASSWORD);
  });

  it("reject a phone already used in this store, but allow it in another store", async () => {
    const phone = nextPhone();
    await createStaff(creator, { name: "First", phone, password: PASSWORD, branchIds: [] });
    await expect(createStaff(creator, { name: "Second", phone, password: PASSWORD, branchIds: [] })).rejects.toMatchObject({ code: "phoneTaken" });
    const other = await createTenant();
    await createStaff(await actor(other.userId, other.slug), { name: "Elsewhere", phone, password: PASSWORD, branchIds: [] });
  });

  it("lose their sessions and the store on deactivation, and get them back on activation", async () => {
    const { membershipId, userId } = await newStaff(creator);
    await adminQuery("insert into auth_session (id, expires_at, token, user_id) values ($1, now() + interval '1 day', $1, $2)", [`s-${userId}`, userId]);
    await setStaffActive(creator, membershipId, false);
    expect(await adminQuery("select id from auth_session where user_id = $1", [userId])).toEqual([]);
    expect(await getMembership(userId, t.slug)).toBeNull();
    await setStaffActive(creator, membershipId, true);
    expect(await getMembership(userId, t.slug)).not.toBeNull();
    expect((await adminQuery<{ action: string }>("select action from audit_logs where object_id = $1 order by chain_seq", [membershipId])).map((r) => r.action)).toEqual([
      "staff.create",
      "staff.deactivate",
      "staff.activate",
    ]);
  });

  it("get a new hash, no sessions and a forced change on password reset", async () => {
    const { membershipId, userId } = await newStaff(creator);
    await adminQuery("update memberships set must_change_password = false where id = $1", [membershipId]);
    const [before] = await adminQuery<{ password: string }>("select password from auth_account where user_id = $1", [userId]);
    await adminQuery("insert into auth_session (id, expires_at, token, user_id) values ($1, now() + interval '1 day', $1, $2)", [`s-${userId}`, userId]);
    await resetStaffPassword(creator, membershipId, "brand-new-temp-pass");
    const [after] = await adminQuery<{ password: string }>("select password from auth_account where user_id = $1", [userId]);
    expect(after.password).not.toBe(before.password);
    expect(after.password).not.toContain("brand-new-temp-pass");
    expect(await adminQuery("select id from auth_session where user_id = $1", [userId])).toEqual([]);
    expect(await adminQuery("select must_change_password from memberships where id = $1", [membershipId])).toEqual([{ must_change_password: true }]);
    expect(await adminQuery("select diff from audit_logs where object_id = $1 and action = 'staff.password_reset'", [membershipId])).toEqual([{ diff: null }]);
  });

  it("cannot own a store", async () => {
    await expect(
      createTenantForOwner({ userId: seller.userId, storeName: "Side store", slug: uniqueSlug(), branchName: "Main" }),
    ).rejects.toBeInstanceOf(StaffAccountError);
  });

  it("reject ids that are not UUIDs as not found", async () => {
    await expect(setStaffActive(creator, "not-a-uuid", false)).rejects.toMatchObject({ code: "notFound" });
    await expect(newStaff(creator, ["not-a-uuid"])).rejects.toMatchObject({ code: "notFound" });
  });
});

describe("staff of another tenant", () => {
  it("cannot be listed, managed or given this tenant's branches", async () => {
    const { membershipId } = await newStaff(creator);
    const other = await createTenant();
    const intruder = await actor(other.userId, other.slug);
    expect((await listStaff(intruder)).map((m) => m.membershipId)).not.toContain(membershipId);
    await expect(setStaffActive(intruder, membershipId, false)).rejects.toMatchObject({ code: "notFound" });
    await expect(resetStaffPassword(intruder, membershipId, "hijacked-password")).rejects.toMatchObject({ code: "notFound" });
    await expect(updateStaffAccess(intruder, membershipId, { branchIds: [] })).rejects.toMatchObject({ code: "notFound" });
    await expect(newStaff(intruder, [secondBranchId])).rejects.toMatchObject({ code: "notFound" });
    expect(await adminQuery("select status from memberships where id = $1", [membershipId])).toEqual([{ status: "active" }]);
  });
});
