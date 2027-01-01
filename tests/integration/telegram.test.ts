import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/telegram/[tenantId]/route";
import { addDays, addMonthsClamped, businessDate } from "@/lib/dates";
import { confirmAgreement, setDisputed } from "@/server/services/agreements";
import { createProduct, searchForSale } from "@/server/services/catalog";
import { createCustomer, deleteCustomer, getCustomer } from "@/server/services/customers";
import { recordPayment, reversePayment } from "@/server/services/payments";
import { remind, runDailyJob } from "@/server/services/reminders";
import { completeSale } from "@/server/services/sales";
import { getStoreSettings, updateStoreSettings } from "@/server/services/settings";
import { botStatus, connectBot, disconnectBot, issueTelegramLink, unlinkTelegram } from "@/server/services/telegram";
import { actor, adminQuery, createTenant } from "../helpers";

// The store's Telegram bot (DECISIONS D-035). Telegram itself is played by a stub; synthetic data only.

type Call = { token: string; method: string; params: Record<string, unknown> };
let calls: Call[] = [];
// What Telegram answers to a call; undefined = success.
let refuse: (call: Call) => { status: number; description: string } | undefined = () => undefined;
let webhookElsewhere = "";
let nextBot = Math.floor(Math.random() * 1e9);
const newToken = () => `${++nextBot}:${"A".repeat(35)}`;
const sent = (token: string) => calls.filter((c) => c.token === token && c.method === "sendMessage").map((c) => c.params as { chat_id: number; text: string });
const plain = (text: string) => text.replaceAll("\u00a0", " ");

type Store = Awaited<ReturnType<typeof createTenant>> & { owner: Awaited<ReturnType<typeof actor>>; token: string; variantId: string };

async function openStore(): Promise<Store> {
  const t = await createTenant();
  const owner = await actor(t.userId, t.slug);
  await createProduct(owner, { name: "Cable", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "TG-1", barcode: null, price: 900_000n, cost: 1n });
  const [variant] = await searchForSale(owner, "TG-1");
  const token = newToken();
  await connectBot(owner, token);
  return { ...t, owner, token, variantId: variant.variantId };
}

// 900 000 in three payments, the first a month from now.
const firstDue = addMonthsClamped(businessDate(), 1);
async function debtor(store: Store, name: string) {
  const c = (await createCustomer(store.owner, { fullName: name, phone: "998900000091", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } }, true)) as { id: string };
  const sale = await completeSale(store.owner, {
    customerId: c.id,
    type: "installment",
    lines: [{ variantId: store.variantId, serial: null, qty: 1, discount: 0n }],
    idempotencyKey: randomUUID(),
    terms: { markup: 0n, downPayment: 0n, count: 3, firstDue, downMethod: "cash" },
  } as Parameters<typeof completeSale>[1]);
  await confirmAgreement(store.owner, sale.agreementId!, true);
  return { id: c.id, agreementId: sale.agreementId! };
}

const secretOf = (token: string) => calls.find((c) => c.token === token && c.method === "setWebhook")!.params.secret_token as string;
let secrets: Record<string, string> = {};

async function say(store: Store, chatId: number, content: string | object, secret = secrets[store.token]) {
  const request = new Request(`http://localhost/api/telegram/${store.tenantId}`, {
    method: "POST",
    headers: { "x-telegram-bot-api-secret-token": secret },
    body: JSON.stringify({ update_id: 1, message: { message_id: 1, ...(typeof content === "string" ? { text: content } : content), chat: { id: chatId, type: "private" } } }),
  });
  const response = await POST(request, { params: Promise.resolve({ tenantId: store.tenantId }) });
  return { status: response.status, text: response.ok ? plain(((await response.json()) as { text: string }).text) : "" };
}
const codeOf = ({ path }: { path: string }) => new URL(path).searchParams.get("start")!;
const start = async (store: Store, chatId: number, customerId?: string) => say(store, chatId, `/start ${codeOf(await issueTelegramLink(store.owner, customerId))}`);
const remindersOn = async (store: Store) => updateStoreSettings(store.owner, { ...(await getStoreSettings(store.owner)), name: "Test Store", reminders: true });
const outboxOf = (store: Store) => adminQuery<{ status: string; attempts: number }>("select status, attempts from notification_outbox where tenant_id = $1 order by created_at", [store.tenantId]);
const retryNow = (store: Store) => adminQuery("update notification_outbox set next_attempt_at = now() - interval '1 minute' where tenant_id = $1", [store.tenantId]);

const receipt = { photo: [{ file_id: "x" }] };
let chat = 7_000_000_000; // larger than 32 bits, as Telegram's ids may be
let a: Store;
let b: Store;

beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    const [, token, method] = /^https:\/\/api\.telegram\.org\/bot([^/]+)\/(\w+)$/.exec(url)!;
    const call = { token, method, params: JSON.parse(init.body) };
    calls.push(call);
    const no = refuse(call);
    if (no) return Response.json({ ok: false, error_code: no.status, description: no.description }, { status: no.status });
    const id = Number(token.split(":")[0]);
    return Response.json({ ok: true, result: method === "getMe" ? { id, username: `store_${id}_bot` } : method === "getWebhookInfo" ? { url: webhookElsewhere } : true });
  });
  a = await openStore();
  b = await openStore();
  secrets = { [a.token]: secretOf(a.token), [b.token]: secretOf(b.token) };
});
afterAll(async () => {
  // The other files run the daily job for every store: these bots would then write to the real Telegram.
  await adminQuery("update telegram_bots set token = null");
  vi.unstubAllGlobals();
});
beforeEach(() => {
  calls = [];
  refuse = () => undefined;
  webhookElsewhere = "";
});

const code = (promise: Promise<unknown>) => promise.then(() => "done", (e: { code?: string }) => e.code);

describe("connecting a bot", () => {
  it("keeps the token encrypted and shows only the name", async () => {
    const [row] = await adminQuery<{ token: string }>("select token from telegram_bots where tenant_id = $1", [a.tenantId]);
    expect(row.token).not.toContain("AAAA");
    expect(await botStatus(a.owner)).toEqual({ username: `store_${a.token.split(":")[0]}_bot`, sellerLinked: false });
  });

  it("refuses a wrong token, a bot of another site and a bot of another store", async () => {
    refuse = () => ({ status: 401, description: "Unauthorized" });
    expect(await code(connectBot(a.owner, newToken()))).toBe("botToken");
    refuse = () => undefined;
    webhookElsewhere = "https://other.example/hook";
    expect(await code(connectBot(a.owner, newToken()))).toBe("telegramBotBusy");
    webhookElsewhere = "";
    calls = [];
    expect(await code(connectBot(a.owner, b.token))).toBe("telegramBotTaken");
    expect(calls.map((c) => c.method)).not.toContain("setWebhook");
    expect((await botStatus(b.owner))?.username).toContain(b.token.split(":")[0]);
  });

  it("changes nothing when Telegram refuses the webhook", async () => {
    refuse = (c) => (c.method === "setWebhook" ? { status: 400, description: "bad webhook" } : undefined);
    expect(await code(connectBot(a.owner, newToken()))).toBe("telegramFailed");
    expect((await botStatus(a.owner))?.username).toContain(a.token.split(":")[0]);
  });

  it("lets go of the bot it replaces or disconnects, unless that one already answers elsewhere", async () => {
    const store = await openStore();
    const released = () => calls.filter((c) => c.method === "deleteWebhook").map((c) => c.token);
    const second = newToken();
    // The new bot has no webhook yet; the old one still has the store's, set when the site had another address.
    refuse = (c) => {
      webhookElsewhere = c.token === second ? "" : `https://former.example/api/telegram/${store.tenantId}`;
      return undefined;
    };
    await connectBot(store.owner, second);
    expect(released()).toEqual([store.token]);
    refuse = () => undefined;
    webhookElsewhere = "";
    await connectBot(store.owner, second); // the same bot again keeps its webhook
    expect(released()).toEqual([store.token]);
    webhookElsewhere = "https://other.example/hook"; // the seller has moved the bot to another service
    await disconnectBot(store.owner);
    expect(released()).toEqual([store.token]);
  });
});

describe("messages to the bot", () => {
  it("answers only Telegram, and only for its own store", async () => {
    expect((await say(a, ++chat, "Qarzim", "")).status).toBe(404);
    expect((await say(a, chat, "Qarzim", secrets[b.token])).status).toBe(404);
    expect((await say({ ...a, tenantId: "nonsense" as typeof a.tenantId }, chat, "Qarzim")).status).toBe(404);
    expect((await say({ ...a, tenantId: randomUUID() }, chat, "Qarzim")).status).toBe(404);
    expect((await say(a, chat, "Qarzim")).text).toContain("sotuvchidan oling");
  });

  it("connects a customer by the link and shows what is left", async () => {
    const { id, agreementId } = await debtor(a, "Linked Customer");
    const mine = ++chat;
    expect((await start(a, mine, id)).text).toContain("Qarzim");
    expect((await getCustomer(a.owner, id)).consent.telegram).toBe(true);
    await recordPayment(a.owner, { agreementId, amount: 100_000n, method: "card", reference: null, note: null, idempotencyKey: randomUUID() });
    const { text } = await say(a, mine, "Qarzim");
    expect(text).toContain("Qoldi: 800 000 soʻm");
    expect(text).toContain("200 000 soʻm");
    // The first chat keeps the place until the seller disconnects it.
    expect((await start(a, ++chat, id)).text).toContain("boshqa Telegramga");
    await unlinkTelegram(a.owner, id);
    expect((await say(a, mine, "Qarzim")).text).toContain("sotuvchidan oling");
  });

  it("shows a connected person their debt when they open their old link again", async () => {
    const { id } = await debtor(a, "Opens The Link Again");
    const [old, sellers] = [codeOf(await issueTelegramLink(a.owner, id)), codeOf(await issueTelegramLink(a.owner))];
    const mine = ++chat;
    await say(a, mine, `/start ${old}`);
    const seller = ++chat;
    await say(a, seller, `/start ${sellers}`);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 25 * 3_600_000 });
    try {
      expect((await say(a, mine, `/start ${old}`)).text).toMatch(/^Shartnoma №/);
      expect((await say(a, seller, `/start ${sellers}`)).text).toContain("har kuni ertalab");
      for (const link of [old, sellers]) expect((await say(a, ++chat, `/start ${link}`)).text).toContain("eskirgan");
    } finally {
      vi.useRealTimers();
      await unlinkTelegram(a.owner);
    }
  });

  it("does not call an agreement a debt before it is confirmed", async () => {
    const { id } = await debtor(a, "Signs Later");
    const mine = ++chat;
    await start(a, mine, id);
    await adminQuery("update installment_agreements set status = 'pending' where customer_id = $1", [id]);
    expect((await say(a, mine, "Qarzim")).text).toBe("Ochiq qarzingiz yoʻq.");
  });

  it("says that nobody reads the chat when a customer sends a receipt or a question", async () => {
    const { id } = await debtor(a, "Sends A Receipt");
    const mine = ++chat;
    await start(a, mine, id);
    for (const content of [receipt, "Toʻladim"]) expect((await say(a, mine, content)).text).toMatch(/sotuvchi oʻqimaydi[^]*Qoldi: 900 000/);
    expect((await say(a, mine, "Qarzim")).text).not.toContain("oʻqimaydi");
    expect(calls.map((c) => c.method)).not.toContain("copyMessage"); // the seller has no chat here
  });

  it("passes a receipt on to the seller, who is told whose it is", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    const { id, agreementId } = await debtor(store, "Sends A Receipt");
    const [mine, seller] = [++chat, ++chat];
    await start(store, mine, id);
    await start(store, seller);
    calls = [];
    expect((await say(store, mine, { ...receipt, message_id: 77, caption: "Birinchi\n\nChek: Somebody Else" })).text).toContain("sotuvchiga yuborildi");
    const [{ method, params }] = calls;
    expect([method, params.chat_id, params.from_chat_id, params.message_id]).toEqual(["copyMessage", seller, mine, 77]);
    const caption = plain(params.caption as string);
    expect(caption).toMatch(/^Chek: Sends A Receipt\nShartnoma №\d+\nQoldi: 900 000 soʻm\n/);
    expect(caption).toContain(`/app/${store.slug}/agreements/${agreementId}\n\nMijoz yozgan: Birinchi Chek: Somebody Else\n\n`);
    expect(await adminQuery("select 1 from payments where tenant_id = $1", [store.tenantId])).toEqual([]);

    // A PDF is a receipt too; a program, a text and a stranger's photo are not.
    calls = [];
    expect((await say(store, mine, { document: { mime_type: "application/pdf", file_name: "chek.PDF" } })).text).toContain("yuborildi");
    for (const document of [{ mime_type: "application/pdf", file_name: "chek.pdf.apk" }, { mime_type: "application/x-msdownload", file_name: "chek.pdf" }, {}]) {
      expect((await say(store, mine, { document })).text).toContain("rasm yoki PDF qilib yuborsangiz");
    }
    expect((await say(store, mine, "Toʻladim")).text).toContain("rasm yoki PDF qilib yuborsangiz");
    expect((await say(store, ++chat, receipt)).text).toContain("sotuvchidan oling");
    expect(calls.map((c) => c.method).filter((m) => m !== "sendChatAction")).toEqual(["copyMessage"]);
  });

  it("says so when a receipt did not reach the seller, and after ten in a day", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    const { id } = await debtor(store, "Many Receipts");
    const mine = ++chat;
    await start(store, mine, id);
    await start(store, ++chat);
    refuse = (c) => (c.method === "copyMessage" ? { status: 400, description: "Bad Request: message can't be copied" } : undefined);
    expect((await say(store, mine, receipt)).text).toContain("yetib bormadi");
    refuse = () => undefined;
    for (let i = 0; i < 10; i++) expect((await say(store, mine, receipt)).text).toContain("yuborildi");
    calls = [];
    expect((await say(store, mine, receipt)).text).toContain("yetib bormadi");
    expect(calls).toEqual([]);
    // The seller blocked the bot: the store forgets the chat, and the customer is no longer promised anything.
    await adminQuery("update telegram_bots set seller_chat_id = $2 where tenant_id = $1", [store.tenantId, ++chat]);
    const { id: other } = await debtor(store, "Seller Is Gone");
    await start(store, ++chat, other);
    refuse = (c) => (c.method === "copyMessage" ? { status: 403, description: "Forbidden: bot was blocked by the user" } : undefined);
    expect((await say(store, chat, receipt)).text).toContain("yetib bormadi");
    expect((await botStatus(store.owner))?.sellerLinked).toBe(false);
    expect((await say(store, chat, receipt)).text).toContain("oʻqimaydi");
  });

  it("tells the customer when a payment is recorded and when it is reversed", async () => {
    const { id, agreementId } = await debtor(a, "Hears About It");
    const pay = (amount: bigint, idempotencyKey: string = randomUUID()) => recordPayment(a.owner, { agreementId, amount, method: "transfer", reference: null, note: null, idempotencyKey });
    calls = [];
    await pay(100_000n);
    expect(calls).toEqual([]); // not connected
    const mine = ++chat;
    await start(a, mine, id);
    calls = [];
    const key = randomUUID();
    await pay(300_000n, key);
    await pay(300_000n, key); // the form was sent twice
    expect(sent(a.token)).toHaveLength(1);
    expect(sent(a.token)[0].chat_id).toBe(mine);
    expect(plain(sent(a.token)[0].text)).toMatch(/^Toʻlovingiz qabul qilindi: 300 000 soʻm\.\n\nShartnoma №\d+\nQoldi: 500 000 soʻm\nKeyingi toʻlov: .*200 000 soʻm$/);
    const last = await pay(500_000n);
    expect(plain(sent(a.token)[1].text)).toMatch(/500 000 soʻm\.\n\nShartnoma №\d+ toʻliq toʻlandi/);
    await reversePayment(a.owner, last.id, "Mistake");
    expect(plain(sent(a.token)[2].text)).toMatch(/^Sotuvchi 500 000 soʻm toʻlovingizni bekor qildi\.[^]*Qoldi: 500 000 soʻm/);
    expect(sent(a.token)[2].text).not.toContain("Mistake");

    // A payment stands whatever Telegram says, and nobody is written to against their will.
    refuse = (c) => (c.method === "sendMessage" ? { status: 502, description: "Bad Gateway" } : undefined);
    expect((await pay(100_000n)).replay).toBe(false);
    refuse = () => undefined;
    calls = [];
    await adminQuery(`update customers set consent = jsonb_set(consent, '{telegram}', 'false') where id = $1`, [id]);
    await pay(100_000n);
    expect(calls).toEqual([]);
    await adminQuery(`update customers set consent = jsonb_set(consent, '{telegram}', 'true') where id = $1`, [id]);
    refuse = (c) => (c.method === "sendMessage" ? { status: 401, description: "Unauthorized" } : undefined);
    await pay(50_000n);
    expect(await botStatus(a.owner)).toBeNull(); // the settings ask for a new token
    await connectBot(a.owner, a.token);
    refuse = (c) => (c.method === "sendMessage" ? { status: 403, description: "Forbidden: bot was blocked by the user" } : undefined);
    await pay(50_000n);
    expect((await getCustomer(a.owner, id)).telegramChatId).toBeNull();
  });

  it("ends the links made before a disconnection, for a customer and for the seller", async () => {
    const { id } = await debtor(a, "Wrong Person");
    for (const customerId of [id, undefined]) {
      const old = codeOf(await issueTelegramLink(a.owner, customerId));
      await say(a, ++chat, `/start ${old}`);
      await unlinkTelegram(a.owner, customerId);
      expect((await say(a, chat, `/start ${old}`)).text).toContain("eskirgan");
      expect((await say(a, chat, "Qarzim")).text).toContain("sotuvchidan oling");
      expect((await start(a, ++chat, customerId)).text).not.toContain("eskirgan");
    }
    await unlinkTelegram(a.owner);
  });

  it("ends the links of a deleted customer, also when a reopened debt brings them back", async () => {
    const { id, agreementId } = await debtor(a, "Deleted Customer");
    const old = codeOf(await issueTelegramLink(a.owner, id));
    await say(a, ++chat, `/start ${old}`);
    const paid = await recordPayment(a.owner, { agreementId, amount: 900_000n, method: "cash", reference: null, note: null, idempotencyKey: randomUUID() });
    await deleteCustomer(a.owner, id);
    await reversePayment(a.owner, paid.id, "Mistake");
    expect((await say(a, chat, `/start ${old}`)).text).toContain("eskirgan");
  });

  it("refuses links that are changed, late or of another store", async () => {
    const { id } = await debtor(a, "Careful Customer");
    const good = codeOf(await issueTelegramLink(a.owner, id));
    const changed = `${good[0] === "A" ? "B" : "A"}${good.slice(1)}`;
    for (const bad of [changed, "x", good.slice(0, 40)]) expect((await say(a, ++chat, `/start ${bad}`)).text).toContain("eskirgan");
    expect((await say(b, chat, `/start ${good}`)).text).not.toContain("Qarzim");
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 25 * 3_600_000 });
    try {
      expect((await say(a, chat, `/start ${good}`)).text).toContain("eskirgan");
    } finally {
      vi.useRealTimers();
    }
    expect((await getCustomer(a.owner, id)).telegramChatId).toBeNull();
    expect(await code(issueTelegramLink(b.owner, id))).toBe("notFound");
  });
});

describe("a reminder sent by the seller", () => {
  it("goes to the customer's chat once a day, and to nobody else's customer", async () => {
    const store = await openStore();
    const { id, agreementId } = await debtor(store, "Asked Customer");
    expect(await code(remind(store.owner, agreementId))).toBe("telegramNotLinked");
    secrets[store.token] = secretOf(store.token);
    await start(store, ++chat, id);
    expect(await code(remind(b.owner, agreementId))).toBe("notFound");

    // Telegram is down: nothing is recorded, so the seller can press again.
    refuse = (c) => (c.method === "sendMessage" ? { status: 502, description: "Bad Gateway" } : undefined);
    expect(await code(remind(store.owner, agreementId))).toBe("telegramFailed");
    refuse = () => undefined;
    calls = [];
    expect(await code(remind(store.owner, agreementId))).toBe("done");
    expect(sent(store.token)).toHaveLength(1);
    expect(sent(store.token)[0].chat_id).toBe(chat);
    expect(plain(sent(store.token)[0].text)).toMatch(/^Eslatma: \d\d\.\d\d\.\d{4} kuni 300 000 soʻm toʻlov muddati\. Shartnoma №\d+\./);
    expect(await code(remind(store.owner, agreementId))).toBe("alreadyReminded");
    expect(sent(store.token)).toHaveLength(1);
    expect(await outboxOf(store)).toEqual([{ status: "sent", attempts: 1 }]);
  });

  it("goes out after all when the customer or the bot comes back the same day", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    const { id, agreementId } = await debtor(store, "Back Today");
    await start(store, ++chat, id);
    refuse = (c) => (c.method === "sendMessage" ? { status: 403, description: "Forbidden: bot was blocked by the user" } : undefined);
    expect(await code(remind(store.owner, agreementId))).toBe("telegramNotLinked");
    refuse = () => undefined;
    await start(store, chat, id);

    // The token was withdrawn: the settings ask for a new one at once, not only after the next morning's job.
    refuse = (c) => (c.method === "sendMessage" ? { status: 401, description: "Unauthorized" } : undefined);
    expect(await code(remind(store.owner, agreementId))).toBe("telegramOff");
    expect(await botStatus(store.owner)).toBeNull();
    refuse = () => undefined;
    await connectBot(store.owner, store.token);
    expect(await code(remind(store.owner, agreementId))).toBe("done");
    expect(await code(remind(store.owner, agreementId))).toBe("alreadyReminded");
    expect(await outboxOf(store)).toEqual([{ status: "sent", attempts: 1 }]);
  });

  it("forgets a customer who blocked the bot", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    const { id, agreementId } = await debtor(store, "Blocked Us");
    await start(store, ++chat, id);
    refuse = (c) => (c.method === "sendMessage" ? { status: 403, description: "Forbidden: bot was blocked by the user" } : undefined);
    expect(await code(remind(store.owner, agreementId))).toBe("telegramNotLinked");
    expect((await getCustomer(store.owner, id)).telegramChatId).toBeNull();
  });
});

describe("the daily job", () => {
  it("reminds a connected customer once, in their own chat", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await remindersOn(store);
    const { id } = await debtor(store, "Reminded Customer");
    await debtor(store, "Not Connected");
    await start(store, ++chat, id);
    await runDailyJob(addDays(firstDue, -1));
    await runDailyJob(addDays(firstDue, -1));
    expect(sent(store.token)).toHaveLength(1);
    expect(sent(store.token)[0]).toMatchObject({ chat_id: chat });
    expect(plain(sent(store.token)[0].text)).toMatch(/ertaga .* 300 000 soʻm .*Test Store/);
  });

  it("names the store's card in every reminder and beside a debt, and only there", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await remindersOn(store);
    await updateStoreSettings(store.owner, { ...(await getStoreSettings(store.owner)), name: "Test Store", card: "8600060921090842" });
    const { id, agreementId } = await debtor(store, "Card Payer");
    const mine = ++chat;
    await start(store, mine, id);
    const line = /\nToʻlov kartasi: 8600 0609 2109 0842$/;
    await runDailyJob(addDays(firstDue, -1));
    await remind(store.owner, agreementId);
    expect(sent(store.token).map((m) => line.test(m.text))).toEqual([true, true]);
    expect((await say(store, mine, "Qarzim")).text).toMatch(line);
    expect((await say(store, ++chat, "Qarzim")).text).not.toContain("8600"); // a stranger
    // Once the seller has a chat, the customer is asked for the receipt. By hand goes what the page has shown.
    await start(store, ++chat);
    calls = [];
    await runDailyJob(firstDue);
    const asks = /0842\nOʻtkazgach, chekni shu yerga yuboring\.$/;
    expect(sent(store.token).filter((m) => m.chat_id === mine).map((m) => asks.test(m.text))).toEqual([true]);
    expect((await say(store, mine, "Qarzim")).text).toMatch(asks);
    await recordPayment(store.owner, { agreementId, amount: 900_000n, method: "transfer", reference: null, note: null, idempotencyKey: randomUUID() });
    expect((await say(store, mine, "Qarzim")).text).toBe("Ochiq qarzingiz yoʻq.");
  });

  // The page of a disputed agreement promises both (agreements.disputeLead).
  it("leaves a disputed agreement out; the seller can still remind by hand", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await remindersOn(store);
    const { id, agreementId } = await debtor(store, "Disputing Customer");
    await start(store, ++chat, id);
    await setDisputed(store.owner, agreementId, true);
    await runDailyJob(firstDue);
    expect(sent(store.token)).toHaveLength(0);
    expect(await code(remind(store.owner, agreementId))).toBe("done");
    expect(sent(store.token)).toHaveLength(1);
  });

  it("asks for what is left when a part was paid between two tries", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await remindersOn(store);
    const { id, agreementId } = await debtor(store, "Part Paid");
    await start(store, ++chat, id);
    refuse = (c) => (c.method === "sendMessage" ? { status: 502, description: "Bad Gateway" } : undefined);
    await runDailyJob(firstDue);
    refuse = () => undefined;
    await recordPayment(store.owner, { agreementId, amount: 100_000n, method: "cash", reference: null, note: null, idempotencyKey: randomUUID() });
    calls = [];
    await retryNow(store);
    await runDailyJob(firstDue);
    expect(sent(store.token)).toHaveLength(1);
    expect(plain(sent(store.token)[0].text)).toContain("200 000 soʻm");
  });

  it("tries again after a failure, but not once the customer has paid", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await remindersOn(store);
    const { id, agreementId } = await debtor(store, "Retry Customer");
    await start(store, ++chat, id);
    refuse = (c) => (c.method === "sendMessage" ? { status: 502, description: "Bad Gateway" } : undefined);
    await runDailyJob(firstDue);
    expect(await outboxOf(store)).toEqual([{ status: "pending", attempts: 1 }]);
    refuse = () => undefined;
    await retryNow(store);
    await runDailyJob(firstDue);
    expect(await outboxOf(store)).toEqual([{ status: "sent", attempts: 2 }]);

    refuse = (c) => (c.method === "sendMessage" ? { status: 502, description: "Bad Gateway" } : undefined);
    await runDailyJob(addDays(firstDue, 1));
    refuse = () => undefined;
    await recordPayment(store.owner, { agreementId, amount: 300_000n, method: "cash", reference: null, note: null, idempotencyKey: randomUUID() });
    calls = [];
    await retryNow(store);
    await runDailyJob(addDays(firstDue, 1));
    expect(sent(store.token)).toEqual([]);
    expect((await outboxOf(store))[1].status).toBe("cancelled");
  });

  it("never sends yesterday's reminder today", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await remindersOn(store);
    const { id } = await debtor(store, "Late Customer");
    await start(store, ++chat, id);
    refuse = (c) => (c.method === "sendMessage" ? { status: 502, description: "Bad Gateway" } : undefined);
    await runDailyJob(addDays(firstDue, -1));
    refuse = () => undefined;
    calls = [];
    await retryNow(store);
    await runDailyJob(firstDue);
    expect(sent(store.token).map((m) => m.text.includes("bugun"))).toEqual([true]);
    expect((await outboxOf(store)).map((r) => r.status).sort()).toEqual(["cancelled", "sent"]);
  });

  it("forgets a chat that blocked the bot, and a bot whose token was withdrawn", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await remindersOn(store);
    const { id } = await debtor(store, "Blocking Customer");
    await start(store, ++chat, id);
    refuse = (c) => (c.method === "sendMessage" ? { status: 403, description: "Forbidden: bot was blocked by the user" } : undefined);
    await runDailyJob(firstDue);
    expect((await getCustomer(store.owner, id)).telegramChatId).toBeNull();
    expect(await outboxOf(store)).toEqual([{ status: "cancelled", attempts: 1 }]);

    refuse = () => undefined;
    await start(store, chat, id);
    refuse = (c) => (c.token === store.token ? { status: 401, description: "Unauthorized" } : undefined);
    await runDailyJob(addDays(firstDue, 1));
    expect(await botStatus(store.owner)).toBeNull();
  });

  it("sends a cancelled reminder when it is wanted again the same day, and only once", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await remindersOn(store);
    const { id } = await debtor(store, "Unblocked Us");
    await start(store, ++chat, id);
    refuse = (c) => (c.method === "sendMessage" ? { status: 403, description: "Forbidden: bot was blocked by the user" } : undefined);
    await runDailyJob(firstDue);
    refuse = () => undefined;
    await start(store, chat, id);
    calls = [];
    await runDailyJob(firstDue);
    await runDailyJob(firstDue);
    expect(sent(store.token)).toHaveLength(1);
  });

  it("sends the seller one list a day, with today's and late payments", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await debtor(store, "Payer Today");
    expect((await start(store, ++chat)).text).toContain("har kuni ertalab");
    await runDailyJob(firstDue);
    await runDailyJob(firstDue);
    expect(sent(store.token)).toHaveLength(1);
    expect(plain(sent(store.token)[0].text)).toMatch(/Bugun toʻlaydi:\n• Payer Today, №\d+: 300 000 soʻm$/);
    calls = [];
    await runDailyJob(addDays(firstDue, 2));
    expect(plain(sent(store.token)[0].text)).toMatch(/Kechikkan:\n• Payer Today, №\d+: 300 000 soʻm, 2 kun$/);
    // A failed list does not hold up anything and goes out on the next run.
    calls = [];
    refuse = (c) => (c.method === "sendMessage" ? { status: 502, description: "Bad Gateway" } : undefined);
    await runDailyJob(addDays(firstDue, 3));
    refuse = () => undefined;
    await runDailyJob(addDays(firstDue, 3));
    expect(sent(store.token)).toHaveLength(2);
  });

  it("begins a longer list with whom to call first: today's customers and the longest overdue", async () => {
    const store = await openStore();
    secrets[store.token] = secretOf(store.token);
    await start(store, ++chat);
    for (const name of ["Payer A", "Payer B", "Payer C"]) await debtor(store, name);
    await runDailyJob(firstDue);
    expect(sent(store.token)[0].text).not.toContain("Avval");
    await debtor(store, "Payer D");
    await adminQuery("update installment_schedule_items i set due_date = due_date - 9 from installment_agreements a join customers c on c.id = a.customer_id where a.id = i.agreement_id and c.full_name = 'Payer D' and i.seq = 1 and a.tenant_id = $1", [store.tenantId]);
    await adminQuery("update telegram_bots set list_sent_on = null where tenant_id = $1", [store.tenantId]);
    calls = [];
    await runDailyJob(firstDue);
    const text = plain(sent(store.token)[0].text);
    expect(text).toMatch(/Avval shularga qoʻngʻiroq qiling:\n• Payer A, .*\n• Payer B, .*\n• Payer D, №\d+: 300 000 soʻm, 9 kun\n\nBugun toʻlaydi:\n• Payer A/);
    expect(text.match(/•/g)).toHaveLength(7);
    // More late ones than the list has room for: everybody who pays today is still there.
    for (let i = 0; i < 20; i++) await debtor(store, `Late ${i}`);
    await adminQuery("update installment_schedule_items i set due_date = due_date - 8 from installment_agreements a join customers c on c.id = a.customer_id where a.id = i.agreement_id and c.full_name like 'Late %' and i.seq = 1 and a.tenant_id = $1", [store.tenantId]);
    await adminQuery("update telegram_bots set list_sent_on = null where tenant_id = $1", [store.tenantId]);
    calls = [];
    await runDailyJob(firstDue);
    const long = plain(sent(store.token)[0].text);
    expect(long).toMatch(/qiling:\n• Payer A, .*\n• Payer B, .*\n• Payer D, .*\n\nBugun toʻlaydi:\n• Payer A, .*\n• Payer B, .*\n• Payer C, .*\n\nKechikkan:/);
    expect(long).toMatch(/Yana 4 ta shartnoma saytda\.$/);
  });
});

describe("disconnecting", () => {
  it("asks for the token again when the site's secret was replaced", async () => {
    await adminQuery("update telegram_bots set token = '00' || token where tenant_id = $1", [a.tenantId]);
    expect(await botStatus(a.owner)).toBeNull();
    await connectBot(a.owner, a.token);
    expect(await botStatus(a.owner)).not.toBeNull();
  });

  it("stops answering; the same bot finds its customers again, another bot does not", async () => {
    const { id } = await debtor(b, "Returning Customer");
    await start(b, ++chat, id);
    await disconnectBot(b.owner);
    expect(await botStatus(b.owner)).toBeNull();
    expect((await say(b, chat, "Qarzim")).status).toBe(404);
    expect(await code(issueTelegramLink(b.owner, id))).toBe("telegramOff");
    await connectBot(b.owner, b.token);
    expect((await say(b, chat, "Qarzim")).text).toContain("Qoldi");
    const other = newToken();
    await connectBot(b.owner, other);
    expect((await say(b, chat, "Qarzim")).status).toBe(404);
    expect((await getCustomer(b.owner, id)).telegramChatId).toBeNull();
  });
});
