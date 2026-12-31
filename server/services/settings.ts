import { and, desc, eq, lte } from "drizzle-orm";
import { z } from "zod";
import { regulatoryParameters, tenants } from "@/db/schema";
import { DEFAULT_PQ294, type Pq294Rules, ROUNDING_UNITS } from "@/lib/installments";
import type { Tx } from "@/server/db";
import { audit, inTenant, ServiceError } from "@/server/services/context";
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
  reminders: z.boolean().catch(false),
  card: z.string().regex(/^(\d{16})?$/).catch(""), // customers pay to it; shown in reminders and by the bot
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
  const { name, ...settings } = input;
  const next = storeSettingsSchema.parse(settings);
  return inTenant(actor, async (tx) => {
    const before = await loadSettings(tx);
    await tx.update(tenants).set({ name, settings: next }).where(eq(tenants.id, actor.tenant.id));
    const changed = (Object.keys(next) as (keyof StoreSettings)[]).filter((k) => before[k] !== next[k]);
    await audit(tx, actor, { action: "store.settings", objectType: "tenant", objectId: actor.tenant.id, diff: { changed, name } });
  });
}

// The rules on a business date. The base calculation value (BHM) is set by decree for everybody, so it is not a
// store setting; without one nothing is guessed and no instalment sale is made (DECISIONS D-044).
export async function pq294Rules(tx: Tx, date: string): Promise<Pq294Rules & { bhm: bigint }> {
  const [row] = await tx
    .select({ value: regulatoryParameters.value })
    .from(regulatoryParameters)
    .where(and(eq(regulatoryParameters.key, "bhm"), lte(regulatoryParameters.effectiveFrom, date)))
    .orderBy(desc(regulatoryParameters.effectiveFrom))
    .limit(1);
  if (!row) throw new ServiceError("bhmMissing");
  return { ...DEFAULT_PQ294, bhm: row.value };
}
