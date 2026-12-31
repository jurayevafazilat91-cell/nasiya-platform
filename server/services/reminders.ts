import { and, asc, eq, inArray, lte, notInArray, sql } from "drizzle-orm";
import { agreements, customers, memberships, outbox, scheduleItems, telegramBots, tenantSlugs, tenants } from "@/db/schema";
import { firstToAsk } from "@/lib/assistant";
import { addDays, businessDate, formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { RECEIPT_HINT, reminderText, type ReminderFacts } from "@/lib/reminder";
import { deliver, smsEnabled } from "@/server/adapters/notify";
import { TelegramError } from "@/server/adapters/telegram";
import { db, type Tx, withContext } from "@/server/db";
import { itemPaid } from "@/server/services/agreements";
import { audit, inTenant, requireId, ServiceError } from "@/server/services/context";
import { dueRows } from "@/server/services/reports";
import { loadSettings } from "@/server/services/settings";
import { openBot, type OpenBot, sendToChat } from "@/server/services/telegram";
import type { Membership } from "@/server/services/tenancy";

// Customer reminders through the outbox (PRD I-2, I-3) and the seller's daily list in Telegram (D-035).

// Customer reminder rules: days from today to the due date (D-1, D, D+1, D+7).
const RULES = [
  { rule: "before", days: 1 },
  { rule: "due", days: 0 },
  { rule: "late1", days: -1 },
  { rule: "late7", days: -7 },
] as const;

type JobTotals = { tenants: number; queued: number; sent: number; failed: number; errors: number };

// Queues today's reminders. Null for a closed store: it has no active member and sends nothing.
async function queueReminders(tx: Tx, tenantId: string, today: string, totals: JobTotals) {
  const [tenant] = await tx.select({ name: tenants.name }).from(tenants).innerJoin(memberships, eq(memberships.tenantId, tenants.id)).where(and(eq(tenants.id, tenantId), eq(memberships.status, "active")));
  if (!tenant) return null;
  totals.tenants++;
  const bot = await openBot(tx);
  const settings = await loadSettings(tx);
  const open = !settings.reminders
    ? []
    : await tx
        .select({ id: scheduleItems.id, dueDate: scheduleItems.dueDate, amount: scheduleItems.amount, paid: itemPaid, number: agreements.number, customerId: agreements.customerId, consent: customers.consent, chatId: customers.telegramChatId })
        .from(scheduleItems)
        .innerJoin(agreements, eq(agreements.id, scheduleItems.agreementId))
        .innerJoin(customers, eq(customers.id, agreements.customerId))
        .where(and(eq(agreements.status, "active"), inArray(scheduleItems.dueDate, RULES.map((r) => addDays(today, r.days))), sql`${itemPaid} < ${scheduleItems.amount}`));
  const wanted: string[] = [];
  for (const i of open) {
    const rule = RULES.find((r) => addDays(today, r.days) === i.dueDate)!.rule;
    // Only with the customer's consent and a channel that reaches them.
    const channel = i.consent.telegram && i.chatId && bot ? "telegram" : i.consent.sms && smsEnabled() ? "sms" : null;
    if (!channel) continue;
    const dedupeKey = `${i.id}:${rule}:${i.dueDate}`;
    wanted.push(dedupeKey);
    const queued = await tx
      .insert(outbox)
      .values({
        tenantId,
        channel,
        customerId: i.customerId,
        templateKey: rule,
        payload: { amount: (i.amount - i.paid).toString(), dueDate: i.dueDate, number: String(i.number), store: tenant.name },
        dedupeKey,
      })
      // One that waits for another try asks for what is left now. A cancelled one is wanted again: the customer
      // unblocked the bot, the seller connected it again, or a payment was reversed.
      .onConflictDoUpdate({
        target: [outbox.tenantId, outbox.dedupeKey],
        set: { payload: sql`excluded.payload`, status: "pending" },
        setWhere: sql`${outbox.status} = 'cancelled' or (${outbox.status} = 'pending' and ${outbox.payload} <> excluded.payload)`,
      })
      .returning({ id: outbox.id });
    totals.queued += queued.length;
  }
  // A reminder that failed before and is not wanted now: paid since, consent withdrawn, or written for another day.
  await tx.update(outbox).set({ status: "cancelled" }).where(and(eq(outbox.status, "pending"), notInArray(outbox.dedupeKey, wanted)));
  return { bot, card: settings.card };
}

const MAX_ATTEMPTS = 5;

// Sends one reminder in its own transaction, so a failure later never sends it twice. False when nothing is left.
// What is due is told by the database's clock: it has queued the reminder, and ours may be behind it.
// A failure retries with backoff (5, 10, 20, 40 minutes) when the job runs again, then gives up.
async function sendNext(tenantId: string, bot: OpenBot | null, card: string, totals: JobTotals) {
  return withContext({ tenantId }, async (tx) => {
    const [due] = await tx
      .select({ row: outbox, phone: customers.phone, chatId: customers.telegramChatId })
      .from(outbox)
      .innerJoin(customers, eq(customers.id, outbox.customerId))
      .where(and(eq(outbox.status, "pending"), lte(outbox.nextAttemptAt, sql`now()`)))
      .orderBy(asc(outbox.nextAttemptAt))
      .limit(1)
      .for("update", { of: outbox, skipLocked: true });
    if (!due) return false;
    const { row, phone, chatId } = due;
    const attempts = row.attempts + 1;
    const text = reminderText(-RULES.find((r) => r.rule === row.templateKey)!.days, row.payload as ReminderFacts, card);
    try {
      let sent = true;
      if (row.channel === "sms") await deliver({ channel: "sms", to: `+${phone}`, text });
      else sent = !!bot && !!chatId && (await sendToChat(tx, bot, chatId, text + (card && bot.sellerChatId ? RECEIPT_HINT : "")));
      await tx.update(outbox).set(sent ? { status: "sent", attempts, sentAt: new Date(), lastError: null } : { status: "cancelled", attempts }).where(eq(outbox.id, row.id));
      if (sent) totals.sent++;
    } catch (e) {
      const failed = attempts >= MAX_ATTEMPTS;
      await tx
        .update(outbox)
        .set({ attempts, status: failed ? "failed" : "pending", lastError: String((e as Error).message).slice(0, 200), nextAttemptAt: new Date(Date.now() + 5 * 60_000 * 2 ** (attempts - 1)) })
        .where(eq(outbox.id, row.id));
      if (failed) totals.failed++;
      // The token was withdrawn: the other reminders would fail the same way.
      if (e instanceof TelegramError && e.status === 401) return false;
    }
    return true;
  });
}

// "Eslatma" on the start page: the seller reminds a connected customer now, at most once a day per agreement.
// The text is the one the page has shown: everything due up to today or, before that, the next instalment.
export async function remind(actor: Membership, agreementId: string) {
  requireId(agreementId);
  const today = businessDate();
  const refused = await inTenant(actor, async (tx) => {
    const { items: [due] } = await dueRows(tx, today, null, 1, eq(agreements.id, agreementId));
    if (!due) throw new ServiceError("notFound");
    const [customer] = await tx.select({ chatId: customers.telegramChatId, consent: customers.consent }).from(customers).where(eq(customers.id, due.customerId));
    const bot = await openBot(tx);
    if (!bot || !customer.chatId || !customer.consent.telegram) throw new ServiceError("telegramNotLinked");
    const payload = { amount: due.amount.toString(), dueDate: due.dueDate, number: String(due.number), store: actor.tenant.name };
    const [row] = await tx
      .insert(outbox)
      .values({ tenantId: actor.tenant.id, channel: "telegram", customerId: due.customerId, templateKey: "manual", payload, dedupeKey: `${agreementId}:manual:${today}`, status: "sent", attempts: 1, sentAt: new Date() })
      // Today's earlier one did not arrive.
      .onConflictDoUpdate({ target: [outbox.tenantId, outbox.dedupeKey], set: { payload, status: "sent", sentAt: new Date() }, setWhere: eq(outbox.status, "cancelled") })
      .returning({ id: outbox.id });
    if (!row) throw new ServiceError("alreadyReminded");
    // What sendToChat forgot (the chat, or a withdrawn token) has to stay forgotten, so those two are returned.
    // Any other failure undoes everything, and the seller can press again.
    const code = await sendToChat(tx, bot, customer.chatId, reminderText(due.days, payload, (await loadSettings(tx)).card)).then(
      (ok) => (ok ? null : "telegramNotLinked"),
      (e: Error) => {
        console.warn("reminder not sent:", e.message);
        if (e instanceof TelegramError && e.status === 401) return "telegramOff";
        throw new ServiceError("telegramFailed");
      },
    );
    if (code) await tx.update(outbox).set({ status: "cancelled", sentAt: null }).where(eq(outbox.id, row.id));
    else await audit(tx, actor, { action: "reminder.send", objectType: "agreement", objectId: agreementId });
    return code;
  });
  if (refused) throw new ServiceError(refused);
}

const LIST_ROWS = 20; // a message has room for 4096 characters

// The seller's list for the day (D-035): who pays today and who is late. Names, because the seller has to know who.
function renderList(today: string, { total, items: all }: Awaited<ReturnType<typeof dueRows>>) {
  const dueAll = all.filter((i) => i.days === 0);
  const lateAll = all.filter((i) => i.days > 0);
  // Each group keeps half of the rows and takes what the other leaves: many late ones do not push today's out.
  const due = dueAll.slice(0, Math.max(LIST_ROWS / 2, LIST_ROWS - lateAll.length));
  const late = lateAll.slice(0, LIST_ROWS - due.length);
  const shown = due.length + late.length;
  const line = (i: (typeof all)[number]) => `• ${i.customerName}, №${i.number}: ${formatUzs(i.amount)} soʻm${i.days > 0 ? `, ${i.days} kun` : ""}${i.disputed ? " (nizoli)" : ""}`;
  const group = (title: string, rows: typeof all) => (rows.length ? [`${title}:`, ...rows.map(line), ""] : []);
  const first = firstToAsk(dueAll, lateAll);
  return [
    `Toʻlovlar, ${formatDate(today)}`,
    "",
    // Counted by code, like the assistant's window (D-046). A list as short as this one needs no order.
    ...(shown > first.length ? group("Avval shularga qoʻngʻiroq qiling", first) : []),
    ...group("Bugun toʻlaydi", due),
    ...group("Kechikkan", late),
    total === 0 ? "Bugun toʻlov kutilmaydi, kechikkanlar ham yoʻq." : total > shown ? `Yana ${total - shown} ta shartnoma saytda.` : "",
  ].join("\n").trim();
}

// Once a day. When it fails, the next run of the same day tries again with fresh figures.
async function sendList(tenantId: string, bot: OpenBot, today: string, totals: JobTotals) {
  const chatId = bot.sellerChatId;
  if (!chatId || bot.listSentOn === today) return;
  await withContext({ tenantId }, async (tx) => {
    const text = renderList(today, await dueRows(tx, today, 0, 500));
    try {
      if (!(await sendToChat(tx, bot, chatId, text))) return;
      await tx.update(telegramBots).set({ listSentOn: today }).where(eq(telegramBots.tenantId, tenantId));
      totals.sent++;
    } catch (e) {
      totals.failed++;
      console.warn("daily list not sent for tenant", tenantId, (e as Error).message);
    }
  });
}

// shortcut: 40 reminders per run for all stores together, because a free Worker may make 50 requests in one; the
// rest goes out an hour later. Raise it on Workers Paid.
const MAX_REMINDERS = 40;

// The daily job (cron → /api/jobs/daily). It runs hourly in the morning, so a failed message gets another try;
// every reminder has a dedupe key and the list its date. One tenant's failure does not stop the others.
export async function runDailyJob(today = businessDate()) {
  const totals: JobTotals = { tenants: 0, queued: 0, sent: 0, failed: 0, errors: 0 };
  let left = MAX_REMINDERS;
  const tenantIds = (await db.selectDistinct({ id: tenantSlugs.tenantId }).from(tenantSlugs)).map((r) => r.id);
  for (const tenantId of tenantIds) {
    try {
      const store = await withContext({ tenantId }, (tx) => queueReminders(tx, tenantId, today, totals));
      if (!store) continue;
      if (store.bot) await sendList(tenantId, store.bot, today, totals);
      while (left > 0 && (await sendNext(tenantId, store.bot, store.card, totals))) left--;
    } catch (e) {
      totals.errors++;
      console.error("daily job failed for tenant", tenantId, (e as Error).message);
    }
  }
  return totals;
}
