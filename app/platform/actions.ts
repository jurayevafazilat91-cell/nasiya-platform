"use server";

import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { bhmInput, type FormState, parseForm, planInput, subscriptionInput } from "@/lib/validation";
import { failed } from "@/server/actions";
import { requireUser } from "@/server/auth/session";
import { isPlatformAdmin, setBhm, setSubscription, setTenantStatus, updatePlan } from "@/server/services/platform";

// Platform administration (PRD P-1…P-3). Every action re-checks the admin list.
async function requireAdmin() {
  const user = await requireUser();
  if (!isPlatformAdmin(user)) notFound();
  return user;
}

async function run(change: () => Promise<unknown>, values?: FormState["values"]): Promise<FormState> {
  try {
    await change();
  } catch (e) {
    return failed(e, values);
  }
  revalidatePath("/platform");
  return { notice: "common.saved" };
}

export async function setTenantStatusAction(tenantId: string, status: "active" | "suspended"): Promise<FormState> {
  const admin = await requireAdmin();
  return run(() => setTenantStatus(admin.id, tenantId, status));
}

export async function setSubscriptionAction(tenantId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = parseForm(subscriptionInput, formData);
  if (!parsed.ok) return parsed.state;
  const { planKey, status, periodEnd } = parsed.data;
  return run(() => setSubscription(admin.id, tenantId, { planKey, status, currentPeriodEnd: periodEnd }), parsed.values);
}

export async function updatePlanAction(key: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(planInput, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  return run(() => updatePlan(key, { name: d.planName, limits: { branches: d.maxBranches, staff: d.maxStaff, products: d.maxProducts }, priceUzs: d.priceUzs, isPublic: d.isPublic }), parsed.values);
}

export async function setBhmAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = parseForm(bhmInput, formData);
  if (!parsed.ok) return parsed.state;
  return run(() => setBhm(admin.id, parsed.data.bhm, parsed.data.effectiveFrom), parsed.values);
}
