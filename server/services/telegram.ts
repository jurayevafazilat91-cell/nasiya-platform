import { createHmac, timingSafeEqual } from "node:crypto";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { and, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { agreements, auditLogs, customers, paymentReversals, payments, telegramBots, tenants, tenantSlugs } from "@/db/schema";
import { businessDate, dayRange, formatDate } from "@/lib/dates";
import { env } from "@/lib/env";
import { formatUzs } from "@/lib/money";
import { cardLine, RECEIPT_HINT } from "@/lib/reminder";
import { callTelegram, TelegramError } from "@/server/adapters/telegram";
import { type Tx, withContext } from "@/server/db";
import { customerAgreements, scheduleOf } from "@/server/services/agreements";
import { answerCustomer } from "@/server/services/assistant";
import { audit, inTenant, lockKey, mapPgError, requireId, ServiceError } from "@/server/services/context";
import { liveCustomer } from "@/server/services/customers";
import { loadSettings } from "@/server/services/settings";
import { answerSeller, pressGoods, readDocument, SELLER_HELP } from "@/server/services/telegram-seller";
import { type Membership, sellerOf } from "@/server/services/tenancy";

// The store's own Telegram bot (DECISIONS D-035). A bot cannot write to a person first, so customers and the
// seller connect their chat by opening a link of the bot and pressing Start.
// shortcut: the bot speaks Uzbek only, like the reminders; customers have no language field yet.

const sign = (text: string) => createHmac("sha256", env.BETTER_AUTH_SECRET).update(`telegram:${text}`).digest();
const equal = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

// Telegram repeats this value in every request, so nobody else can speak for it. Another bot has another value.
const webhookSecret = (tenantId: string, botId: number) => sign(`webhook:${tenantId}:${botId}`).toString("base64url");

const webhookPath = (tenantId: string) => `/api/telegram/${tenantId}`;
// Messages, and presses of the buttons under a list of goods.
const webhook = (tenantId: string, botId: number) => ({
  url: `${env.BETTER_AUTH_URL}${webhookPath(tenantId)}`,
  secret_token: webhookSecret(tenantId, botId),
  allowed_updates: ["message", "callback_query"],
});

// Asks Telegram on the seller's behalf: a refusal becomes a message on the form.
async function ask<T>(token: string, method: string, params?: object) {
  try {
    return await callTelegram<T>(token, method, params);
  } catch (e) {
    console.warn(`${method} failed:`, (e as Error).message);
    throw new ServiceError(e instanceof TelegramError && [401, 404].includes(e.status) ? "botToken" : "telegramFailed");
  }
}

export async function connectBot(actor: Membership, token: string) {
  const tenantId = actor.tenant.id;
  const me = await ask<{ id: number; username: string }>(token, "getMe");
  // Taking over a bot that already answers for another site would silently break it there.
  const { url } = await ask<{ url: string }>(token, "getWebhookInfo");
  if (url && !url.startsWith(`${env.BETTER_AUTH_URL}/`)) throw new ServiceError("telegramBotBusy");
  const bot = { botId: me.id, username: me.username, token: await symmetricEncrypt({ key: env.BETTER_AUTH_SECRET, data: token }) };
  const replaced = await inTenant(actor, async (tx) => {
    const [before] = await tx.select({ botId: telegramBots.botId }).from(telegramBots).for("update");
    const other = before && before.botId !== me.id;
    const old = other ? await openBot(tx) : null;
    await tx.insert(telegramBots).values({ tenantId, ...bot }).onConflictDoUpdate({ target: telegramBots.tenantId, set: bot });
    if (other) {
      // A new bot may not write to people who only started the old one.
      await tx.update(telegramBots).set({ sellerChatId: null }).where(eq(telegramBots.tenantId, tenantId));
      await tx.update(customers).set({ telegramChatId: null }).where(eq(customers.tenantId, tenantId));
    }
    await audit(tx, actor, { action: "telegram.connect", objectType: "tenant", objectId: tenantId, diff: { username: me.username } });
    await ask(token, "setWebhook", { ...webhook(tenantId, me.id), drop_pending_updates: true });
    return old;
  }).catch((e) => mapPgError(e, { telegram_bots_bot_id_key: "telegramBotTaken" }));
  if (replaced) await release(replaced);
}

// The site already ignores this bot; Telegram is told to stop asking. One that the seller has moved to another
// service, or to another store here, keeps answering there. Only the path is compared: the site may have moved.
async function release(bot: OpenBot) {
  try {
    const { url } = await callTelegram<{ url: string }>(bot.token, "getWebhookInfo");
    if (url.endsWith(webhookPath(bot.tenantId))) await callTelegram(bot.token, "deleteWebhook");
  } catch (e) {
    console.warn("deleteWebhook failed:", (e as Error).message);
  }
}

export async function disconnectBot(actor: Membership) {
  const bot = await inTenant(actor, async (tx) => {
    const open = await openBot(tx);
    if (!open) return null;
    await tx.update(telegramBots).set({ token: null }).where(eq(telegramBots.tenantId, actor.tenant.id));
    await audit(tx, actor, { action: "telegram.disconnect", objectType: "tenant", objectId: actor.tenant.id });
    return open;
  });
  if (bot) await release(bot);
}

// For the pages: never the token.
export function botStatus(actor: Membership) {
  return inTenant(actor, async (tx) => {
    const bot = await openBot(tx);
    return bot && { username: bot.username, sellerLinked: bot.sellerChatId !== null };
  });
}

// The connected bot with its token readable. A token written under an older BETTER_AUTH_SECRET counts as not
// connected, so the seller can connect the bot again.
export async function openBot(tx: Tx) {
  const [bot] = await tx.select().from(telegramBots);
  if (!bot?.token) return null;
  const token = await symmetricDecrypt({ key: env.BETTER_AUTH_SECRET, data: bot.token }).catch(() => null);
  return token ? { ...bot, token } : null;
}
export type OpenBot = NonNullable<Awaited<ReturnType<typeof openBot>>>;

// False: this chat cannot be written to any more, and the store forgets it. Other failures are thrown.
export const sendToChat = (tx: Tx, bot: OpenBot, chatId: number, text: string) => toChat(tx, bot, chatId, "sendMessage", { text });

async function toChat(tx: Tx, bot: OpenBot, chatId: number, method: "sendMessage" | "copyMessage", params: object) {
  try {
    await callTelegram(bot.token, method, { chat_id: chatId, ...params });
    return true;
  } catch (e) {
    if (e instanceof TelegramError && e.gone) {
      await tx.update(customers).set({ telegramChatId: null }).where(eq(customers.telegramChatId, chatId));
      await tx.update(telegramBots).set({ sellerChatId: null }).where(eq(telegramBots.sellerChatId, chatId));
      return false;
    }
    // The token was withdrawn in BotFather: the settings page asks for a new one.
    if (e instanceof TelegramError && e.status === 401) await tx.update(telegramBots).set({ token: null }).where(eq(telegramBots.tenantId, bot.tenantId));
    throw e;
  }
}

// "?start=" takes 64 characters of base64url: whose link it is (16 bytes), until when (4) and a signature (16).
// The first chat that opens the link takes it; the seller can disconnect that chat.
const LINK_SECONDS = 24 * 3600;
const hex = (id: string) => id.replaceAll("-", "");
const linkMac = (body: Buffer, cuts: number) => sign(`link:${body.toString("hex")}:${cuts}`).subarray(0, 16);

// How often this Telegram was disconnected, by the seller or by deleting the customer. It is part of the signature,
// so a wrong person cannot come back with the link they have: disconnecting ends every link made before it.
const cutsOf = (tx: Tx, id: string) => tx.$count(auditLogs, and(inArray(auditLogs.action, ["telegram.unlink", "customer.delete"]), eq(auditLogs.objectId, sql`${id}::uuid::text`)));
// Connecting and disconnecting one Telegram wait for each other.
const lockLink = (tx: Tx, tenantId: string, id: string) => lockKey(tx, tenantId, "telegram", hex(id));

function linkCode(id: string, cuts: number) {
  const body = Buffer.alloc(20);
  body.write(hex(id), "hex");
  body.writeUInt32BE(Math.floor(Date.now() / 1000) + LINK_SECONDS, 16);
  return Buffer.concat([body, linkMac(body, cuts)]).toString("base64url");
}

async function linkOwner(tx: Tx, tenantId: string, code: string) {
  const bytes = Buffer.from(code, "base64url");
  const body = bytes.subarray(0, 20);
  if (bytes.length !== 36 || body.readUInt32BE(16) * 1000 < Date.now()) return null;
  const owner = body.toString("hex", 0, 16);
  await lockLink(tx, tenantId, owner);
  return equal(bytes.subarray(20), linkMac(body, await cutsOf(tx, owner))) ? owner : null;
}

// A link for a customer or, without one, for the seller (the store's own id).
export async function issueTelegramLink(actor: Membership, customerId?: string) {
  if (customerId) requireId(customerId);
  const bot = await botStatus(actor);
  if (!bot) throw new ServiceError("telegramOff");
  const id = customerId ?? actor.tenant.id;
  const cuts = await inTenant(actor, async (tx) => {
    if (customerId) {
      const [c] = await tx.select({ id: customers.id }).from(customers).where(and(eq(customers.id, customerId), liveCustomer));
      if (!c) throw new ServiceError("notFound");
    }
    return cutsOf(tx, id);
  });
  return { path: `https://t.me/${bot.username}?start=${linkCode(id, cuts)}` };
}

export async function unlinkTelegram(actor: Membership, customerId?: string) {
  if (customerId) requireId(customerId);
  return inTenant(actor, async (tx) => {
    await lockLink(tx, actor.tenant.id, customerId ?? actor.tenant.id);
    if (customerId) await tx.update(customers).set({ telegramChatId: null }).where(eq(customers.id, customerId));
    else await tx.update(telegramBots).set({ sellerChatId: null }).where(eq(telegramBots.tenantId, actor.tenant.id));
    await audit(tx, actor, { action: "telegram.unlink", objectType: customerId ? "customer" : "tenant", objectId: customerId ?? actor.tenant.id });
  });
}

type Agreement = Awaited<ReturnType<typeof customerAgreements>>[number];

async function leftOf(tx: Tx, a: Agreement) {
  const next = (await scheduleOf(tx, a.id)).find((i) => i.paid < i.amount);
  const lines = [`Shartnoma №${a.number}`, `Qoldi: ${formatUzs(a.total - a.paid)} soʻm`];
  if (a.overdue > 0n) lines.push(`Kechikkan: ${formatUzs(a.overdue)} soʻm`);
  else if (next) lines.push(`Keyingi toʻlov: ${formatDate(next.dueDate)}, ${formatUzs(next.amount - next.paid)} soʻm`);
  return lines.join("\n");
}

// The customers of this chat: a family may share one phone.
const peopleOf = (tx: Tx, chatId: number) => tx.select({ id: customers.id, name: customers.fullName }).from(customers).where(and(liveCustomer, eq(customers.telegramChatId, chatId)));
// Before an agreement is confirmed nobody owes anything.
const openAgreements = async (tx: Tx, customerId: string) => (await customerAgreements(tx, customerId)).filter((a) => a.view !== "completed" && a.view !== "pending");

// What the customers of this chat owe; null for a chat of no customer.
async function debtText(tx: Tx, bot: { sellerChatId: number | null }, chatId: number) {
  const people = await peopleOf(tx, chatId);
  if (!people.length) return null;
  const parts: string[] = [];
  for (const { id } of people) for (const a of await openAgreements(tx, id)) parts.push(await leftOf(tx, a));
  if (!parts.length) return "Ochiq qarzingiz yoʻq.";
  const card = cardLine((await loadSettings(tx)).card);
  return parts.join("\n\n") + card + (card && bot.sellerChatId ? RECEIPT_HINT : "");
}

const RECEIPTS_A_DAY = 10; // of one chat: each one rings the seller's phone

// A customer's receipt goes on to the seller's chat with what it is for (D-035). It records nothing: a receipt can
// be forged. False: it did not arrive.
async function passReceipt(tx: Tx, chatId: number, messageId: number, note: string) {
  const bot = await openBot(tx);
  if (!bot?.sellerChatId) return false;
  const people = await peopleOf(tx, chatId);
  const today = businessDate();
  const passed = await tx.$count(auditLogs, and(eq(auditLogs.action, "telegram.receipt"), inArray(auditLogs.objectId, people.map((p) => p.id)), gte(auditLogs.createdAt, dayRange(today, today).start)));
  if (passed >= RECEIPTS_A_DAY) return false;
  const [{ slug }] = await tx.select({ slug: tenantSlugs.slug }).from(tenantSlugs).where(eq(tenantSlugs.tenantId, bot.tenantId));
  const about: string[] = [];
  for (const { id, name } of people) {
    const open = await openAgreements(tx, id);
    const page = open.length === 1 ? `agreements/${open[0].id}` : `customers/${id}`;
    about.push([`Chek: ${name}`, ...(open.length === 1 ? [await leftOf(tx, open[0])] : []), `${env.BETTER_AUTH_URL}/lock?next=/app/${slug}/${page}`].join("\n"));
  }
  const said = note.replace(/\s+/g, " ").trim().slice(0, 200);
  // Telegram takes 1024 characters: a customer less rather than half a link.
  while (about.length > 1 && about.join("\n\n").length > 700) about.pop();
  const caption = [about.join("\n\n").slice(0, 700), ...(said ? [`Mijoz yozgan: ${said}`] : []), "Pul tushganini bank ilovasida koʻrib, toʻlovni saytga yozing."].join("\n\n");
  try {
    if (!(await toChat(tx, bot, bot.sellerChatId, "copyMessage", { from_chat_id: chatId, message_id: messageId, caption }))) return false;
  } catch (e) {
    console.warn("receipt not passed on:", (e as Error).message);
    return false;
  }
  await tx.insert(auditLogs).values({ tenantId: bot.tenantId, actorKind: "customer", action: "telegram.receipt", objectType: "customer", objectId: people[0].id });
  return true;
}

// Tells a connected customer that a payment was recorded or reversed. The payment stands whatever Telegram says.
// shortcut: one try, because "Qarzim" shows the same figures; use the outbox if lost messages matter.
export async function tellPayment(actor: Membership, paymentId: string) {
  const lost = (e: Error) => console.warn("payment message not sent:", e.message);
  await inTenant(actor, async (tx) => {
    const bot = await openBot(tx);
    if (!bot) return;
    // The agreement's customer, not the payment's: a merge moves only the agreement.
    const [p] = await tx
      .select({ amount: payments.amount, agreementId: payments.agreementId, customerId: customers.id, chatId: customers.telegramChatId, consent: customers.consent, reversed: paymentReversals.paymentId })
      .from(payments)
      .innerJoin(agreements, eq(agreements.id, payments.agreementId))
      .innerJoin(customers, eq(customers.id, agreements.customerId))
      .leftJoin(paymentReversals, eq(paymentReversals.paymentId, payments.id))
      .where(eq(payments.id, paymentId));
    if (!p?.chatId || !p.consent.telegram) return;
    const a = (await customerAgreements(tx, p.customerId)).find((a) => a.id === p.agreementId);
    if (!a) return;
    const sum = `${formatUzs(p.amount)} soʻm`;
    const said = p.reversed ? `Sotuvchi ${sum} toʻlovingizni bekor qildi. ${await callStore(tx)}` : `Toʻlovingiz qabul qilindi: ${sum}.`;
    const left = a.paid >= a.total ? `Shartnoma №${a.number} toʻliq toʻlandi. Rahmat!` : await leftOf(tx, a);
    // Caught here, so that what sendToChat forgot stays forgotten.
    await sendToChat(tx, bot, p.chatId, `${said}\n\n${left}`).catch(lost);
  }).catch(lost);
}

async function callStore(tx: Tx) {
  const { phone } = await loadSettings(tx);
  return `Savolingiz boʻlsa, doʻkonga qoʻngʻiroq qiling${phone ? `: ${phone}` : "."}`;
}

// Whether the person of this link is connected with this very chat. The signature does not matter: a chat only
// learns about itself.
async function isLinked(tx: Tx, tenantId: string, chatId: number, code: string) {
  const bytes = Buffer.from(code, "base64url");
  if (bytes.length !== 36) return false;
  const owner = bytes.toString("hex", 0, 16);
  if (owner === hex(tenantId)) return (await tx.$count(telegramBots, eq(telegramBots.sellerChatId, chatId))) > 0;
  return (await tx.$count(customers, and(eq(customers.id, owner), liveCustomer, eq(customers.telegramChatId, chatId)))) > 0;
}

// Pressing Start is the customer's own consent to the reminders. Null: people come back to the bot through the link
// they have, so an old one is no news for somebody who is connected.
async function link(tx: Tx, tenantId: string, chatId: number, code: string) {
  const owner = await linkOwner(tx, tenantId, code);
  if (!owner) return (await isLinked(tx, tenantId, chatId, code)) ? null : "Havola eskirgan. Sotuvchidan yangisini soʻrang.";
  const seller = owner === hex(tenantId);
  const [linked] = seller
    ? await tx
        .update(telegramBots)
        .set({ sellerChatId: chatId })
        .where(and(eq(telegramBots.tenantId, tenantId), or(isNull(telegramBots.sellerChatId), eq(telegramBots.sellerChatId, chatId))))
        .returning({ id: telegramBots.tenantId })
    : await tx
        .update(customers)
        .set({ telegramChatId: chatId, consent: sql`${customers.consent} || '{"telegram": true}'::jsonb` })
        .where(and(eq(customers.id, owner), liveCustomer, or(isNull(customers.telegramChatId), eq(customers.telegramChatId, chatId))))
        .returning({ id: customers.id });
  if (!linked) return "Bu havola boshqa Telegramga ulangan. Sotuvchidan yangisini soʻrang.";
  await tx.insert(auditLogs).values({ tenantId, actorKind: seller ? "system" : "customer", action: "telegram.link", objectType: seller ? "tenant" : "customer", objectId: linked.id });
  if (seller) return `Ulandi. ${SELLER_HELP}`;
  const [store] = await tx.select({ name: tenants.name }).from(tenants);
  return `${store.name}: toʻlov eslatmalari va tasdiqlari shu yerga keladi. Qancha qolganini koʻrish uchun «Qarzim» tugmasini bosing. Qarzingiz yoki mahsulot narxi haqida savol ham yozishingiz mumkin, javobni AI yozadi. Eslatma kerak boʻlmasa, botni bloklang.`;
}

const chatSchema = z.object({ id: z.number().int(), type: z.literal("private") });
const messageSchema = z.object({
  message_id: z.number().int(),
  text: z.string().default(""),
  caption: z.string().default(""),
  photo: z.array(z.object({ file_id: z.string() })).default([]), // the same picture, the largest last
  document: z.object({ mime_type: z.string().default(""), file_name: z.string().default("") }).optional(),
  chat: chatSchema,
});
const pressSchema = z.object({ id: z.string(), data: z.string(), message: z.object({ message_id: z.number().int(), chat: chatSchema }) });
const updateSchema = z.union([z.object({ update_id: z.number().int(), message: messageSchema }), z.object({ callback_query: pressSchema })]);

// A photo, or a file that is a picture or a PDF by its type and by its name: the bot must not hand the seller a program.
const isReceipt = ({ photo, document: d }: z.infer<typeof messageSchema>) =>
  photo.length > 0 || (!!d && /^(image\/|application\/pdf$)/.test(d.mime_type) && /\.(pdf|jpe?g|png|webp|heic)$/i.test(d.file_name));

// "typing…" for the seconds a model takes.
const typing = (bot: OpenBot, chatId: number) => callTelegram(bot.token, "sendChatAction", { chat_id: chatId, action: "typing" }).catch((e: Error) => console.warn("typing not shown:", e.message));

// One request of Telegram's webhook. The answer travels in the response, so nothing has to be sent.
// Null: not Telegram, or the bot is not connected; then `read` is not called, so a stranger's body is never loaded.
export async function answerTelegram(tenantId: string, secret: string, read: () => Promise<unknown>): Promise<object | null> {
  if (!z.uuid().safeParse(tenantId).success) return null;
  const answer = await withContext({ tenantId }, (tx) => answerIn(tx, tenantId, secret, read));
  // What asks a model runs after the transaction, which would hold a database connection for all that time.
  return typeof answer === "function" ? answer() : answer;
}

async function answerIn(tx: Tx, tenantId: string, secret: string, read: () => Promise<unknown>): Promise<object | null | (() => Promise<object>)> {
  const [row] = await tx.select({ botId: telegramBots.botId, token: telegramBots.token }).from(telegramBots);
  if (!row?.token || !equal(Buffer.from(secret), Buffer.from(webhookSecret(tenantId, row.botId)))) return null;
  const parsed = updateSchema.safeParse(await read());
  const bot = await openBot(tx);
  if (!parsed.success || !bot) return {}; // a group: nothing to answer
  if ("callback_query" in parsed.data) {
    const press = parsed.data.callback_query;
    const actor = bot.sellerChatId === press.message.chat.id ? await sellerOf(tx) : null;
    return actor ? () => pressGoods(bot, actor, press) : {};
  }
  const { message, update_id } = parsed.data;
  const { text, chat, photo } = message;
  const code = /^\/start (\S+)$/.exec(text)?.[1];
  const linked = code && (await link(tx, tenantId, chat.id, code));
  const debt = await debtText(tx, bot, chat.id);
  const say = (text: string) => ({ method: "sendMessage", chat_id: chat.id, text, ...(debt && { reply_markup: { keyboard: [[{ text: "Qarzim" }]], resize_keyboard: true, is_persistent: true } }) });
  if (linked) return say(linked);
  if (debt && /^(\/start|qarzim)\b/i.test(text)) return say(debt);
  const question = text.startsWith("/") ? "" : text.trim();

  // The seller may be a customer of their own store, to try the bot: then the chat is the seller's.
  if (bot.sellerChatId === chat.id) {
    const actor = await sellerOf(tx);
    if (actor && photo.length)
      return async () => {
        // A bot connected before D-056 is not told of presses yet; for the others this changes nothing.
        await callTelegram(bot.token, "setWebhook", webhook(tenantId, bot.botId)).catch((e: Error) => console.warn("setWebhook failed:", e.message));
        await readDocument(bot, actor, chat.id, update_id, photo[photo.length - 1].file_id);
        return {};
      };
    if (actor && question) return async () => say((await Promise.all([answerSeller(actor, question), typing(bot, chat.id)]))[0]);
    return say(SELLER_HELP);
  }

  if (!debt) return say("Bu bot doʻkon mijozlari uchun. Ulanish havolasini sotuvchidan oling.");
  if (bot.sellerChatId && isReceipt(message)) {
    if (await passReceipt(tx, chat.id, message.message_id, message.caption)) return say("Chekingiz sotuvchiga yuborildi. U toʻlovni yozgach, shu yerga xabar keladi.");
    return say(`Chek sotuvchiga yetib bormadi. ${await callStore(tx)}`);
  }
  // "I have paid" must not look delivered: of this chat the seller gets only the receipts.
  const how = bot.sellerChatId ? " Toʻlov chekini rasm yoki PDF qilib yuborsangiz, unga yetkazaman." : "";
  const unread = `Bu yerdagi xabarlarni sotuvchi oʻqimaydi.${how} ${await callStore(tx)}\n\n${debt}`;
  if (!question || question.length > 300) return say(unread);
  const people = (await peopleOf(tx, chat.id)).map((p) => p.id);
  return async () => say((await Promise.all([answerCustomer(tenantId, people, question), typing(bot, chat.id)]))[0] ?? unread);
}
