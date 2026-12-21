import { asc, eq } from "drizzle-orm";
import { auditLogs, type PlanLimits, plans, platformSettings, SUBSCRIPTION_STATUSES, subscriptions, tenantSlugs, tenants } from "@/db/schema";
import { env } from "@/lib/env";
import { db, withContext } from "@/server/db";
import { ServiceError } from "@/server/services/context";
import { currentPlan, planUsage } from "@/server/services/settings";

// Platform administration (PRD P): tenants, their plan and status, the plan catalogue and the BHM.
// Admins are listed in PLATFORM_ADMIN_EMAILS (DECISIONS D-024); there is no admin role in the DB.

// Only a verified email counts: where verification is off (the Render demo), anyone could sign up
// with an admin's address before the admin does.
export function isPlatformAdmin(user: { email: string; emailVerified: boolean } | null | undefined) {
  const admins = (env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return !!user?.emailVerified && admins.includes(user.email.toLowerCase());
}

export async function listTenants() {
  const slugs = await db.select().from(tenantSlugs).orderBy(asc(tenantSlugs.slug));
  const ids = [...new Set(slugs.map((s) => s.tenantId))];
  return Promise.all(
    ids.map((tenantId) =>
      withContext({ tenantId }, async (tx) => {
        const [tenant] = await tx.select({ id: tenants.id, name: tenants.name, status: tenants.status, createdAt: tenants.createdAt }).from(tenants);
        const [sub] = await tx.select().from(subscriptions);
        return { ...tenant, slug: slugs.find((s) => s.tenantId === tenantId)!.slug, plan: await currentPlan(tx), subscription: sub ?? null, usage: await planUsage(tx) };
      }),
    ),
  );
}

// Recorded in the tenant's own audit log, so the owner sees what the platform changed.
const platformAudit = (tx: Parameters<Parameters<typeof withContext>[1]>[0], tenantId: string, adminId: string, action: string, diff: unknown) =>
  tx.insert(auditLogs).values({ tenantId, actorUserId: adminId, action, objectType: "tenant", objectId: tenantId, diff });

export async function setTenantStatus(adminId: string, tenantId: string, status: "active" | "suspended") {
  await withContext({ tenantId, userId: adminId }, async (tx) => {
    const [t] = await tx.update(tenants).set({ status }).where(eq(tenants.id, tenantId)).returning({ id: tenants.id });
    if (!t) throw new ServiceError("notFound");
    await platformAudit(tx, tenantId, adminId, "platform.tenant_status", { status });
  });
}

export async function setSubscription(adminId: string, tenantId: string, input: { planKey: string; status: (typeof SUBSCRIPTION_STATUSES)[number]; currentPeriodEnd: string | null }) {
  const [plan] = await db.select({ key: plans.key }).from(plans).where(eq(plans.key, input.planKey));
  if (!plan) throw new ServiceError("notFound");
  await withContext({ tenantId, userId: adminId }, async (tx) => {
    await tx
      .insert(subscriptions)
      .values({ tenantId, ...input })
      .onConflictDoUpdate({ target: subscriptions.tenantId, set: { ...input, updatedAt: new Date() } });
    await platformAudit(tx, tenantId, adminId, "platform.subscription", input);
  });
}

export const listPlans = () => db.select().from(plans).orderBy(asc(plans.sort));

export async function updatePlan(key: string, input: { name: string; limits: PlanLimits; priceUzs: bigint | null; isPublic: boolean }) {
  const [p] = await db.update(plans).set(input).where(eq(plans.key, key)).returning({ key: plans.key });
  if (!p) throw new ServiceError("notFound");
}

export async function getBhm() {
  const [row] = await db.select().from(platformSettings).where(eq(platformSettings.key, "bhm_uzs"));
  return row ? { value: BigInt(row.value as string), effectiveFrom: row.effectiveFrom } : null;
}

export async function setBhm(adminId: string, value: bigint, effectiveFrom: string) {
  await db
    .insert(platformSettings)
    .values({ key: "bhm_uzs", value: value.toString(), effectiveFrom, updatedBy: adminId })
    .onConflictDoUpdate({ target: platformSettings.key, set: { value: value.toString(), effectiveFrom, updatedBy: adminId, updatedAt: new Date() } });
}
