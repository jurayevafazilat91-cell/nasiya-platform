import { count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { auditLogs, branches, memberships, type PlanLimits, plans, platformSettings, products, subscriptions, tenants, user } from "@/db/schema";
import { DEFAULT_PQ294, type Pq294Rules, ROUNDING_UNITS } from "@/lib/installments";
import type { Tx } from "@/server/db";
import { audit, ensure, inTenant, ServiceError } from "@/server/services/context";
import type { Membership } from "@/server/services/tenancy";

// Store settings (PRD K-1) live in tenants.settings. Each field falls back to its default, so stores
// created before a setting existed (or with a bad value) keep working.
export const storeSettingsSchema = z.object({
  phone: z.string().max(40).catch(""),
  address: z.string().max(200).catch(""),
  telegram: z.string().max(100).catch(""),
  roundingUnit: z
    .number()
    .refine((v) => (ROUNDING_UNITS as readonly number[]).includes(v))
    .catch(1000),
  discountLimitPercent: z.number().int().min(0).max(100).catch(5),
  pq294Mode: z.enum(["warn", "block"]).catch("warn"),
  storefront: z.boolean().catch(false),
  reminders: z.boolean().catch(false),
});
export type StoreSettings = z.infer<typeof storeSettingsSchema>;

export async function loadSettings(tx: Tx): Promise<StoreSettings> {
  const [row] = await tx.select({ settings: tenants.settings }).from(tenants);
  return storeSettingsSchema.parse(row?.settings ?? {});
}

export function getStoreSettings(actor: Membership) {
  return inTenant(actor, loadSettings);
}

export async function updateStoreSettings(actor: Membership, input: StoreSettings & { name: string }) {
  ensure(actor, "store.settings");
  const { name, ...settings } = input;
  const next = storeSettingsSchema.parse(settings);
  return inTenant(actor, async (tx) => {
    const before = await loadSettings(tx);
    await tx.update(tenants).set({ name, settings: next }).where(eq(tenants.id, actor.tenant.id));
    const changed = (Object.keys(next) as (keyof StoreSettings)[]).filter((k) => before[k] !== next[k]);
    await audit(tx, actor, { action: "store.settings", objectType: "tenant", objectId: actor.tenant.id, diff: { changed, name } });
  });
}

// PQ-294 thresholds; BHM comes from the platform settings (PRD P-3).
export async function pq294Rules(tx: Tx): Promise<Pq294Rules> {
  const [row] = await tx.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, "bhm_uzs"));
  const bhm = typeof row?.value === "string" && /^\d{1,12}$/.test(row.value) ? BigInt(row.value) : null;
  return { ...DEFAULT_PQ294, bhm };
}

// The tenant's plan; a tenant without a subscription row is on "starter" (PRD P-2).
export async function currentPlan(tx: Tx) {
  const [row] = await tx
    .select({ key: plans.key, name: plans.name, limits: plans.limits, status: subscriptions.status, periodEnd: subscriptions.currentPeriodEnd })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.key, subscriptions.planKey));
  if (row) return row;
  const [starter] = await tx.select({ key: plans.key, name: plans.name, limits: plans.limits }).from(plans).where(eq(plans.key, "starter"));
  return { ...starter, status: "active" as const, periodEnd: null };
}

export async function planUsage(tx: Tx): Promise<Record<keyof PlanLimits, number>> {
  const [b] = await tx.select({ n: count() }).from(branches).where(eq(branches.isActive, true));
  const [s] = await tx.select({ n: count() }).from(memberships).where(eq(memberships.status, "active"));
  const [p] = await tx.select({ n: count() }).from(products).where(eq(products.isActive, true));
  return { branches: b.n, staff: s.n, products: p.n };
}

// PRD P-2: adding a branch, staff member or product past the plan's limit is refused with a clear
// message. Called inside the transaction that adds the row.
export async function ensureWithinLimit(tx: Tx, kind: keyof PlanLimits) {
  const { limits } = await currentPlan(tx);
  const limit = limits?.[kind];
  if (limit === null || limit === undefined) return;
  if ((await planUsage(tx))[kind] >= limit) throw new ServiceError("planLimit");
}

export function getPlan(actor: Membership) {
  return inTenant(actor, async (tx) => ({ plan: await currentPlan(tx), usage: await planUsage(tx) }));
}

// The plan page (PRD P-2): limits next to what the store uses.
export async function planOverview(actor: Membership) {
  ensure(actor, "store.settings", "billing.manage");
  return inTenant(actor, async (tx) => ({ plan: await currentPlan(tx), usage: await planUsage(tx) }));
}

// The audit log (PRD K-3) with a check of the hash chain: every row's hash recomputed and linked
// to the previous row's (DECISIONS D-007).
export async function auditTrail(actor: Membership, filter: { action?: string } = {}) {
  ensure(actor, "audit.view");
  return inTenant(actor, async (tx) => {
    const rows = await tx
      .select({ id: auditLogs.id, seq: auditLogs.chainSeq, createdAt: auditLogs.createdAt, action: auditLogs.action, objectType: auditLogs.objectType, objectId: auditLogs.objectId, diff: auditLogs.diff, actorKind: auditLogs.actorKind, actorName: user.name })
      .from(auditLogs)
      .leftJoin(user, eq(user.id, auditLogs.actorUserId))
      .where(filter.action ? eq(auditLogs.action, filter.action) : undefined)
      .orderBy(desc(auditLogs.chainSeq))
      .limit(200);
    const check = await tx.execute<{ checked: number; broken: number }>(sql`
      select count(*)::int as checked,
             count(*) filter (where x.hash <> x.recomputed or x.prev_hash is distinct from x.expected_prev)::int as broken
      from (select a.hash, a.prev_hash, audit_row_hash(a) as recomputed, lag(a.hash) over (order by a.chain_seq) as expected_prev
            from audit_logs a where a.tenant_id = ${actor.tenant.id}) x`);
    const actions = await tx.selectDistinct({ action: auditLogs.action }).from(auditLogs).orderBy(auditLogs.action);
    return { rows, chain: check.rows[0], actions: actions.map((a) => a.action) };
  });
}
