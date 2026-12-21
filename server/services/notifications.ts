import { and, asc, count, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { agreements, customers, inventoryBalances, membershipBranches, membershipRoles, memberships, notifications, outbox, rolePermissions, roles, scheduleItems, tenantSlugs, tenants } from "@/db/schema";
import { addDays, businessDate, formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { customerMessagingEnabled, deliver } from "@/server/adapters/notify";
import { canAccessBranch, type Permission, permissionsFor } from "@/server/authz/permissions";
import { db, type Tx, withContext } from "@/server/db";
import { itemPaid } from "@/server/services/agreements";
import { inTenant } from "@/server/services/context";
import { loadSettings } from "@/server/services/settings";
import type { Membership } from "@/server/services/tenancy";

// Staff in-app notifications (PRD I-1) and customer reminders through the outbox (I-2, I-3).

export type NotificationInput = { permission: Permission; branchId?: string | null; kind: string; dedupeKey: string; data?: Record<string, string | number> };

// One row per active member who holds `permission` and whose branch scope covers `branchId`.
// The dedupe key makes a repeated event (a job run twice) a no-op.
export async function notify(tx: Tx, tenantId: string, n: NotificationInput) {
  const ids = (await tx.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.tenantId, tenantId), eq(memberships.status, "active")))).map((m) => m.id);
  if (!ids.length) return;
  const roleRows = await tx.select({ m: membershipRoles.membershipId, key: roles.key }).from(membershipRoles).innerJoin(roles, eq(roles.id, membershipRoles.roleId)).where(inArray(membershipRoles.membershipId, ids));
  const customRows = await tx
    .select({ m: membershipRoles.membershipId, permission: rolePermissions.permission })
    .from(membershipRoles)
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, membershipRoles.roleId))
    .where(inArray(membershipRoles.membershipId, ids));
  const branchRows = await tx.select({ m: membershipBranches.membershipId, branchId: membershipBranches.branchId }).from(membershipBranches).where(inArray(membershipBranches.membershipId, ids));
  const recipients = ids.filter((id) => {
    const permissions = permissionsFor(roleRows.filter((r) => r.m === id).map((r) => r.key), customRows.filter((r) => r.m === id).map((r) => r.permission));
    const branchIds = branchRows.filter((r) => r.m === id).map((r) => r.branchId);
    return permissions.has(n.permission) && (!n.branchId || canAccessBranch({ branchIds }, n.branchId));
  });
  if (!recipients.length) return;
  await tx
    .insert(notifications)
    .values(recipients.map((membershipId) => ({ tenantId, membershipId, kind: n.kind, dedupeKey: n.dedupeKey, data: n.data ?? {} })))
    .onConflictDoNothing();
}

export function listNotifications(actor: Membership) {
  return inTenant(actor, (tx) => tx.select().from(notifications).where(eq(notifications.membershipId, actor.membershipId)).orderBy(desc(notifications.createdAt)).limit(50));
}

export async function unreadCount(actor: Membership) {
  const [row] = await inTenant(actor, (tx) =>
    tx.select({ n: count() }).from(notifications).where(and(eq(notifications.membershipId, actor.membershipId), isNull(notifications.readAt))),
  );
  return row.n;
}

export function markAllRead(actor: Membership) {
  return inTenant(actor, (tx) =>
    tx.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.membershipId, actor.membershipId), isNull(notifications.readAt))),
  );
}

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

type JobTotals = { tenants: number; notifications: number; queued: number; sent: number; failed: number; errors: number };

async function dailyForTenant(tx: Tx, tenantId: string, today: string, totals: JobTotals) {
  const [tenant] = await tx.select({ name: tenants.name, status: tenants.status }).from(tenants).where(eq(tenants.id, tenantId));
  if (!tenant || tenant.status === "suspended") return;
  totals.tenants++;
  const open = await tx
    .select({ id: scheduleItems.id, dueDate: scheduleItems.dueDate, amount: scheduleItems.amount, paid: itemPaid, branchId: agreements.branchId, number: agreements.number, customerId: agreements.customerId, consent: customers.consent })
    .from(scheduleItems)
    .innerJoin(agreements, eq(agreements.id, scheduleItems.agreementId))
    .innerJoin(customers, eq(customers.id, agreements.customerId))
    .where(and(eq(agreements.status, "active"), lte(scheduleItems.dueDate, addDays(today, 1)), sql`${itemPaid} < ${scheduleItems.amount}`));

  // Staff: what is due today and what is overdue, one notice per branch and day.
  const byBranch = new Map<string, { due: number; dueAmount: bigint; late: number; lateAmount: bigint }>();
  for (const i of open) {
    const b = byBranch.get(i.branchId) ?? { due: 0, dueAmount: 0n, late: 0, lateAmount: 0n };
    if (i.dueDate === today) {
      b.due++;
      b.dueAmount += i.amount - i.paid;
    }
    if (i.dueDate < today) {
      b.late++;
      b.lateAmount += i.amount - i.paid;
    }
    byBranch.set(i.branchId, b);
  }
  for (const [branchId, b] of byBranch) {
    if (b.due) await notify(tx, tenantId, { permission: "payment.record", branchId, kind: "dueToday", dedupeKey: `dueToday:${branchId}:${today}`, data: { count: b.due, amount: b.dueAmount.toString() } });
    if (b.late) await notify(tx, tenantId, { permission: "payment.record", branchId, kind: "overdue", dedupeKey: `overdue:${branchId}:${today}`, data: { count: b.late, amount: b.lateAmount.toString() } });
    totals.notifications += Number(!!b.due) + Number(!!b.late);
  }

  const low = await tx
    .select({ branchId: inventoryBalances.branchId, n: count() })
    .from(inventoryBalances)
    .where(and(sql`${inventoryBalances.lowStock} > 0`, lte(inventoryBalances.onHand, inventoryBalances.lowStock)))
    .groupBy(inventoryBalances.branchId);
  for (const l of low) {
    await notify(tx, tenantId, { permission: "inventory.receive", branchId: l.branchId, kind: "lowStock", dedupeKey: `lowStock:${l.branchId}:${today}`, data: { count: l.n } });
    totals.notifications++;
  }

  // Customers: only with the store's reminders on, a working channel and the customer's consent.
  const settings = await loadSettings(tx);
  if (!settings.reminders || !customerMessagingEnabled()) return;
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
  const totals: JobTotals = { tenants: 0, notifications: 0, queued: 0, sent: 0, failed: 0, errors: 0 };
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
