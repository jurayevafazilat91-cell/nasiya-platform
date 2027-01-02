import { eq } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { telegramBots } from "@/db/schema";
import { env } from "@/lib/env";
import type { GoodsDocument } from "@/lib/goods";
import { formatUzs, withMarkup } from "@/lib/money";
import { goodsInput } from "@/lib/validation";
import uz from "@/messages/uz.json";
import { callTelegram, telegramFile } from "@/server/adapters/telegram";
import type { Tx } from "@/server/db";
import { MAX_BYTES } from "@/server/photo";
import { askAssistant, QUESTIONS_A_DAY } from "@/server/services/assistant";
import { inTenant, ServiceError } from "@/server/services/context";
import { addGoods, readGoodsPhoto } from "@/server/services/goods";
import type { OpenBot } from "@/server/services/telegram";
import type { Membership } from "@/server/services/tenancy";

// Tally AI in the seller's own chat of the store's bot (DECISIONS D-056): the same questions and the same photo of a
// supplier's document as in the window on the site. Uzbek only, like the bot.

const t = createTranslator({ locale: "uz", messages: uz, namespace: "goods" });
const MAX_QUESTION = 300; // as in the window

export const SELLER_HELP = `Bugungi toʻlovlar roʻyxati har kuni ertalab, mijozlar cheki esa yuborilishi bilan shu yerga keladi.

Menga savol yozing, masalan: «Bu oy qancha foyda boʻldi?» yoki «Bugun kimdan pul olaman?»
Yangi mahsulot kelsa, yuk xatini rasmga olib yuboring: roʻyxatini chiqaraman, siz bitta tugma bilan qoʻshasiz.`;

export async function answerSeller(actor: Membership, question: string) {
  if (question.length > MAX_QUESTION) return `Savol uzun boʻlib ketdi. Uni ${MAX_QUESTION} belgidan qisqa yozing.`;
  try {
    const result = await askAssistant(actor, question, "uz");
    if (!result.ok) return result.error === "off" ? "Savollarga javob beradigan AI hali ulanmagan." : "Hozir javob bera olmadim. Birozdan keyin qayta soʻrang.";
    // A model knows a customer only by the agreement's number; the name is put back here, once.
    const named = new Set<string>();
    return result.text.replace(/№\s?(\d+)/g, (said, number: string) => {
      const name = !named.has(number) && result.agreements.find((a) => a.number === Number(number))?.name;
      named.add(number);
      return name ? `${said} (${name})` : said;
    });
  } catch (e) {
    if (e instanceof ServiceError) return `Bugungi ${QUESTIONS_A_DAY} ta savol tugadi, ertaga yana soʻrashingiz mumkin.`;
    throw e;
  }
}

const MARKUPS = [5, 10, 15, 20, 30];
const MAX_TEXT = 4_000; // Telegram takes 4096
const KEPT = 5; // lists that wait for the button
const page = (actor: Membership, path = "") => `${env.BETTER_AUTH_URL}/lock?next=/app/${actor.tenant.slug}${path}`;

// A row as it would be added; goods the store already has keep their price.
const withPrice = (r: GoodsDocument["rows"][number], percent: number) => goodsInput.safeParse([{ ...r, price: r.now ?? (r.cost && withMarkup(BigInt(r.cost), percent).toString()) }]).data?.[0];
const toAdd = (goods: GoodsDocument, percent: number) => goods.rows.flatMap((r) => withPrice(r, percent) ?? []);

const listed = (goods: GoodsDocument, percent: number) =>
  goods.rows
    .map((r, i) => {
      const row = withPrice(r, percent);
      const facts = [r.qty && t("pieces", { count: r.qty }), r.cost && `tannarxi ${formatUzs(r.cost)}`, row && `narxi ${formatUzs(row.price)}`].filter(Boolean).join(", ");
      const notes = row ? [!r.sure && `⚠️ ${t("check")}`, r.now && t("known"), row.price < row.cost && `⚠️ ${t("below")}`] : ["⚠️ Toʻliq oʻqilmadi, qoʻshilmaydi."];
      return [`${i + 1}. ${[r.product, r.variant].filter(Boolean).join(", ") || "?"}`, facts, ...notes].filter(Boolean).join("\n");
    })
    .join("\n\n");

function listMessage(actor: Membership, goods: GoodsDocument, percent: number) {
  const pieces = goods.rows.every((r) => r.qty) ? goods.rows.reduce((n, r) => n + r.qty!, 0) : 0;
  const head = [t("found", { count: goods.rows.length, pieces }), goods.adds && goods.total && t("adds", { sum: formatUzs(goods.total) }), goods.vat && t("vat"), goods.adds === false && `⚠️ ${t("addsNot")}`].filter(Boolean).join(" ");
  const count = toAdd(goods, percent).length;
  const text = `${head}\n\n${listed(goods, percent)}`;
  const inWindow = (why: string) => ({ text: `${head}\n\n${why} Rasmni saytdagi Tally AI oynasiga tashlang.`, reply_markup: { inline_keyboard: [[{ text: "Saytni ochish", url: page(actor) }]] } });
  if (goods.foreign) return inWindow("Narxlar soʻmda emas, tannarxni oʻzingiz yozasiz.");
  if (text.length > MAX_TEXT) return inWindow("Roʻyxat bu yerga sigʻmaydi.");
  if (!count) return inWindow("Mahsulotlarning nomi yoki narxi toʻliq oʻqilmadi.");
  const markups = goods.rows.some((r) => r.cost && !r.now) ? [MARKUPS.map((p) => ({ text: p === percent ? `✓ ${p}%` : `${p}%`, callback_data: `markup:${p}` }))] : [];
  return {
    text: markups.length ? `${text}\n\nYangi mahsulotlarga ustama ${percent}%. Xato joyi boʻlsa, qoʻshgach saytda tuzatasiz.` : text,
    reply_markup: { inline_keyboard: [...markups, [{ text: t("add", { count }), callback_data: `add:${percent}` }], [{ text: "Bekor qilish", callback_data: "drop" }]] },
  };
}

// The lists of this store that wait for the button, changed one at a time: an album comes as photos at once.
const changeDrafts = (actor: Membership, change: (drafts: (typeof telegramBots.$inferSelect)["goodsDrafts"]) => (typeof telegramBots.$inferSelect)["goodsDrafts"]) =>
  inTenant(actor, async (tx: Tx) => {
    const [row] = await tx.select({ drafts: telegramBots.goodsDrafts }).from(telegramBots).for("update");
    await tx.update(telegramBots).set({ goodsDrafts: change(row.drafts) }).where(eq(telegramBots.tenantId, actor.tenant.id));
  });

// Telegram repeats a request it has waited too long for, and a long list takes up to 80 seconds. Memory is enough:
// one Durable Object serves every store, and forgetting this costs one more reading.
const taken = new Set<string>();

// Reads a photo into a message of the chat: first that it is being read, then the list with its buttons.
export async function readDocument(bot: OpenBot, actor: Membership, chatId: number, updateId: number, fileId: string) {
  const key = `${bot.botId}:${updateId}`;
  if (taken.has(key)) return;
  if (taken.size > 1_000) taken.clear();
  taken.add(key);
  const { message_id } = await callTelegram<{ message_id: number }>(bot.token, "sendMessage", { chat_id: chatId, text: `${t("reading")}\n\n${t("privacy")}` });
  const show = (content: object) => callTelegram(bot.token, "editMessageText", { chat_id: chatId, message_id, ...content });
  try {
    const jpeg = await telegramFile(bot.token, fileId, MAX_BYTES);
    const read = jpeg ? await readGoodsPhoto(actor, jpeg) : { error: "failed" as const };
    if ("error" in read) return void (await show({ text: t(read.error ?? "failed") }));
    if (read.kind === "other") return void (await show({ text: t("other") }));
    const list = listMessage(actor, read, 10);
    await changeDrafts(actor, (drafts) => [...drafts, { message: message_id, goods: read }].slice(-KEPT));
    await show(list);
  } catch (e) {
    const limit = e instanceof ServiceError;
    if (!limit) console.warn("document not read:", (e as Error).message);
    await show({ text: t(limit ? "limit" : "failed") }).catch((e: Error) => console.warn("not told:", e.message));
  }
}

export type Press = { id: string; data: string; message: { message_id: number; chat: { id: number } } };

// A button under a list. The answer replaces the list in its message.
export async function pressGoods(bot: OpenBot, actor: Membership, { id, data, message: { message_id, chat } }: Press) {
  // Stops the button's clock; with a text, tells it in a window.
  const heard = (text?: string) => callTelegram(bot.token, "answerCallbackQuery", { callback_query_id: id, ...(text && { text, show_alert: true }) }).catch((e: Error) => console.warn("press not answered:", e.message));
  const draft = bot.goodsDrafts.find((d) => d.message === message_id);
  const [act, said] = data.split(":");
  const percent = MARKUPS.find((p) => p === Number(said)) ?? 10;
  const edit = (content: object) => ({ method: "editMessageText", chat_id: chat.id, message_id, ...content });
  const forget = () => changeDrafts(actor, (drafts) => drafts.filter((d) => d.message !== message_id));
  if (!draft) {
    await heard("Bu roʻyxat eskirgan. Rasmni qayta yuboring: ikki marta qoʻshilib qolmaydi.");
    return {};
  }
  if (act === "markup") {
    await heard();
    return edit(listMessage(actor, draft.goods, percent));
  }
  if (act === "drop") {
    await Promise.all([heard(), forget()]);
    return edit({ text: "Bekor qilindi, hech narsa qoʻshilmadi." });
  }
  if (act !== "add") return {};
  let done;
  try {
    done = await addGoods(actor, toAdd(draft.goods, percent));
  } catch (e) {
    console.warn("goods not added:", (e as Error).message);
    await heard("Qoʻshib boʻlmadi. Yana bir marta bosing: ikki marta qoʻshilib qolmaydi.");
    return {};
  }
  await Promise.all([heard(), forget()]);
  const summary = [done.added > 0 && t("added", { count: done.added }), done.updated > 0 && t("updated", { count: done.updated }), done.added + done.updated === 0 && t("nothing")].filter(Boolean).join(" ");
  return edit({ text: `✅ ${summary}\n\n${listed(draft.goods, percent)}`, reply_markup: { inline_keyboard: [[{ text: t("see"), url: page(actor, "/products") }]] } });
}
