"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { branchInput, type FormState, parseForm, roleInput, staffAccessInput, staffInput, staffPasswordInput, storeSettingsInput } from "@/lib/validation";
import { requirePermission } from "@/server/auth/session";
import { createBranch, renameBranch, setBranchActive } from "@/server/services/branches";
import { ServiceError } from "@/server/services/context";
import { createRole, deleteRole, updateRole } from "@/server/services/roles";
import { updateStoreSettings } from "@/server/services/settings";
import { createStaff, resetStaffPassword, setStaffActive, updateStaffAccess } from "@/server/services/staff";

// Every action re-checks access with requirePermission (slug and ids come from the client), then
// the service applies the finer rules. Expected refusals become form messages.
async function attempt(slug: string, change: () => Promise<unknown>, done: FormState, values?: FormState["values"]) {
  try {
    await change();
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.code, values };
    throw e;
  }
  revalidatePath(`/app/${slug}`, "layout");
  return done;
}

export async function createBranchAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "store.settings");
  const parsed = parseForm(branchInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => createBranch(actor, parsed.data.branchName), { notice: "branches.created" }, parsed.values);
}

export async function renameBranchAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "store.settings");
  const parsed = parseForm(branchInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => renameBranch(actor, id, parsed.data.branchName), { notice: "common.saved" }, parsed.values);
}

export async function setBranchActiveAction(slug: string, id: string, isActive: boolean): Promise<FormState> {
  const actor = await requirePermission(slug, "store.settings");
  return attempt(slug, () => setBranchActive(actor, id, isActive), { notice: "common.saved" });
}

export async function createRoleAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "store.settings");
  const parsed = parseForm(roleInput, formData);
  if (!parsed.ok) return parsed.state;
  const { roleName, permissions } = parsed.data;
  return attempt(slug, () => createRole(actor, { name: roleName, permissions }), { notice: "roles.created" }, parsed.values);
}

export async function updateRoleAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "store.settings");
  const parsed = parseForm(roleInput, formData);
  if (!parsed.ok) return parsed.state;
  const { roleName, permissions } = parsed.data;
  return attempt(slug, () => updateRole(actor, id, { name: roleName, permissions }), { notice: "common.saved" }, parsed.values);
}

export async function deleteRoleAction(slug: string, id: string): Promise<FormState> {
  const actor = await requirePermission(slug, "store.settings");
  const state = await attempt(slug, () => deleteRole(actor, id), {});
  if (state.error) return state;
  redirect(`/app/${slug}/settings/roles`);
}

export async function createStaffAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "staff.manage");
  const parsed = parseForm(staffInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => createStaff(actor, parsed.data), { notice: "staff.created" }, parsed.values);
}

export async function updateStaffAccessAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "staff.manage");
  const parsed = parseForm(staffAccessInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => updateStaffAccess(actor, id, parsed.data), { notice: "common.saved" }, parsed.values);
}

export async function resetStaffPasswordAction(slug: string, id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "staff.manage");
  const parsed = parseForm(staffPasswordInput, formData);
  if (!parsed.ok) return parsed.state;
  return attempt(slug, () => resetStaffPassword(actor, id, parsed.data.password), { notice: "staff.passwordReset" });
}

export async function setStaffActiveAction(slug: string, id: string, active: boolean): Promise<FormState> {
  const actor = await requirePermission(slug, "staff.manage");
  return attempt(slug, () => setStaffActive(actor, id, active), { notice: "common.saved" });
}

export async function updateStoreSettingsAction(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission(slug, "store.settings");
  const parsed = parseForm(storeSettingsInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  const input = { name: d.storeName, phone: d.storePhone, address: d.storeAddress, telegram: d.telegram, roundingUnit: d.roundingUnit, discountLimitPercent: d.discountLimitPercent, pq294Mode: d.pq294Mode, storefront: d.storefront, reminders: d.reminders };
  return attempt(slug, () => updateStoreSettings(actor, input), { notice: "common.saved" }, parsed.values);
}
