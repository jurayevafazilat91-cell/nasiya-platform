import { and, asc, eq, lte, sql } from "drizzle-orm";
import { agreements, customers, memberships, outbox, scheduleItems, tenantSlugs, tenants } from "@/db/schema";
import { addDays, businessDate, formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { customerMessagingEnabled, deliver } from "@/server/adapters/notify";
import { db, type Tx, withContext } from "@/server/db";
import { itemPaid } from "@/server/services/agreements";
import { loadSettings } from "@/server/services/settings";

// Customer reminders through the outbox (PRD I-2, I-3). What the seller has to do today is on the
// store's start page (reports.ts dueList).

// Customer reminder rules: days from today to the due date (D-1, D, D+1, D+7).
const RULES = [
  { rule: "before", days: 1 },
  { rule: "due", days: 0 },
  { rule: "late1", days: -1 },
  { rule: "late7", days: -7 },
] as const;

// shortcut: Uzbek text only; customers have no language field yet. Never includes the name or
// other personal data beyond what the reminder needs.
function renderReminder(rule: string, p: Record<string, string>) {
  const tail = `Shartnoma №${p.number}. ${p.store}`;
  if (rule === "before") return `Eslatma: ertaga (${formatDate(p.dueDate)}) ${formatUzs(p.amount)} soʻm toʻlov muddati. ${tail}`;
  if (rule === "due") return `Eslatma: bugun ${formatUzs(p.amount)} soʻm toʻlov muddati. ${tail}`;
  return `${formatDate(p.dueDate)} dagi ${formatUzs(p.amount)} soʻm toʻlov kechikmoqda. Iltimos, toʻlovni amalga oshiring. ${tail}`;
}

type JobTotals = { tenants: number; queued: number; sent: number; failed: number; errors: number };

async function dailyForTenant(tx: Tx, tenantId: string, today: string, totals: JobTotals) {
  // A closed store has no active member and sends nothing.
  const [tenant] = await tx.select({ name: tenants.name }).from(tenants).innerJoin(memberships, eq(memberships.tenantId, tenants.id)).where(and(eq(tenants.id, tenantId), eq(memberships.status, "active")));
  if (!tenant) return;
  totals.tenants++;
  // Only with the store's reminders on, a working channel and the customer's consent.
  const settings = await loadSettings(tx);
  if (!settings.reminders || !customerMessagingEnabled()) return;
  const open = await tx
    .select({ id: scheduleItems.id, dueDate: scheduleItems.dueDate, amount: scheduleItems.amount, paid: itemPaid, number: agreements.number, customerId: agreements.customerId, consent: customers.consent })
    .from(scheduleItems)
    .innerJoin(agreements, eq(agreements.id, scheduleItems.agreementId))
    .innerJoin(customers, eq(customers.id, agreements.customerId))
    .where(and(eq(agreements.status, "active"), lte(scheduleItems.dueDate, addDays(today, 1)), sql`${itemPaid} < ${scheduleItems.amount}`));
  for (const i of open) {
    const rule = RULES.find((r) => addDays(today, r.days) === i.dueDate)?.rule;
    const channel = i.consent.telegram ? "telegram" : i.consent.sms ? "sms" : null;
    if (!rule || !channel) continue;
    const queued = await tx
      .insert(outbox)
      .values({
        tenantId,
        channel,
        customerId: i.customerId,
        templateKey: rule,
        payload: { amount: (i.amount - i.paid).toString(), dueDate: i.dueDate, number: String(i.number), store: tenant.name },
        dedupeKey: `${i.id}:${rule}:${i.dueDate}`,
      })
      .onConflictDoNothing()
      .returning({ id: outbox.id });
    totals.queued += queued.length;
  }
}

const MAX_ATTEMPTS = 5;

// Sends due outbox rows. A failure retries with backoff (5, 10, 20, 40 minutes), then gives up.
async function dispatchOutbox(tenantId: string, totals: JobTotals) {
  await withContext({ tenantId }, async (tx) => {
    const due = await tx
      .select({ row: outbox, phone: customers.phone, consent: customers.consent })
      .from(outbox)
      .innerJoin(customers, eq(customers.id, outbox.customerId))
      .where(and(eq(outbox.status, "pending"), lte(outbox.nextAttemptAt, new Date())))
      .orderBy(asc(outbox.nextAttemptAt))
      .limit(100)
      .for("update", { of: outbox, skipLocked: true });
    for (const { row, phone, consent } of due) {
      // Consent withdrawn since the reminder was queued: drop it.
      if (!consent[row.channel as "telegram" | "sms"]) {
        await tx.update(outbox).set({ status: "cancelled" }).where(eq(outbox.id, row.id));
        continue;
      }
      const attempts = row.attempts + 1;
      try {
        await deliver({ channel: row.channel, to: `+${phone}`, text: renderReminder(row.templateKey, row.payload) });
        await tx.update(outbox).set({ status: "sent", attempts, sentAt: new Date(), lastError: null }).where(eq(outbox.id, row.id));
        totals.sent++;
      } catch (e) {
        const failed = attempts >= MAX_ATTEMPTS;
        await tx
          .update(outbox)
          .set({ attempts, status: failed ? "failed" : "pending", lastError: String((e as Error).message).slice(0, 200), nextAttemptAt: new Date(Date.now() + 5 * 60_000 * 2 ** (attempts - 1)) })
          .where(eq(outbox.id, row.id));
        if (failed) totals.failed++;
      }
    }
  });
}

// The daily job (cron → /api/jobs/daily). Safe to run more than once a day: every row it writes
// has a dedupe key. One tenant's failure does not stop the others.
export async function runDailyJob(today = businessDate()) {
  const totals: JobTotals = { tenants: 0, queued: 0, sent: 0, failed: 0, errors: 0 };
  const tenantIds = (await db.selectDistinct({ id: tenantSlugs.tenantId }).from(tenantSlugs)).map((r) => r.id);
  for (const tenantId of tenantIds) {
    try {
      await withContext({ tenantId }, (tx) => dailyForTenant(tx, tenantId, today, totals));
      await dispatchOutbox(tenantId, totals);
    } catch (e) {
      totals.errors++;
      console.error("daily job failed for tenant", tenantId, (e as Error).message);
    }
  }
  return totals;
}
