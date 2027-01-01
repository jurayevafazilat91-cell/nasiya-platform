import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/telegram/[tenantId]/route";
import { addMonthsClamped, businessDate, formatDate } from "@/lib/dates";
import { confirmAgreement } from "@/server/services/agreements";
import { CUSTOMER_QUESTIONS, QUESTIONS_A_DAY } from "@/server/services/assistant";
import { createProduct, listProducts, searchForSale } from "@/server/services/catalog";
import { createCustomer } from "@/server/services/customers";
import { completeSale } from "@/server/services/sales";
import { getStoreSettings, updateStoreSettings } from "@/server/services/settings";
import { connectBot, issueTelegramLink, unlinkTelegram } from "@/server/services/telegram";
import { actor, adminQuery, createTenant } from "../helpers";

// Tally AI in the store's bot (DECISIONS D-056). Telegram and the model are played by stubs; synthetic data only.

const callAi = vi.hoisted(() => vi.fn());
vi.mock("@/server/ai/router", () => ({ callAi }));

type Params = { text?: string; message_id?: number; allowed_updates?: string[]; secret_token?: string; show_alert?: boolean; reply_markup?: { inline_keyboard: { text: string; callback_data?: string; url?: string }[][] } };
let calls: { method: string; params: Params }[] = [];
let noFile = false;
let lastMessage = 500;
let chat = 8_000_000_000;
let update = 1;
const plain = (text = "") => text.replaceAll("\u00a0", " ");
const sentBy = (method: string) => calls.filter((c) => c.method === method).map((c) => c.params);

async function openStore() {
  const t = await createTenant();
  const owner = await actor(t.userId, t.slug);
  await createProduct(owner, { name: "Demofon 16 Pro", brand: "Apple", category: null, isSerialized: false, warrantyMonths: null }, { name: "256GB Black", sku: "AI-1", barcode: null, price: 900_000n, cost: 777_777n });
  await updateStoreSettings(owner, { ...(await getStoreSettings(owner)), name: "Test Store", phone: "+998 90 000 00 01", card: "8600060921090842" });
  calls = [];
  await connectBot(owner, `${Math.floor(Math.random() * 1e9)}:${"A".repeat(35)}`);
  const secret = sentBy("setWebhook")[0].secret_token!;
  const [{ variantId }] = await searchForSale(owner, "AI-1");
  const post = async (body: object) => {
    const response = await POST(new Request(`http://localhost/api/telegram/${t.tenantId}`, { method: "POST", headers: { "x-telegram-bot-api-secret-token": secret }, body: JSON.stringify({ update_id: ++update, ...body }) }), { params: Promise.resolve({ tenantId: t.tenantId }) });
    expect(response.status).toBe(200);
    return (await response.json()) as Params & { method?: string };
  };
  const say = (from: number, content: string | object) => post({ message: { message_id: 1, ...(typeof content === "string" ? { text: content } : content), chat: { id: from, type: "private" } } });
  const press = (from: number, message_id: number, data: string) => post({ callback_query: { id: "press", data, message: { message_id, chat: { id: from, type: "private" } } } });
  const start = async (customerId?: string) => {
    await say(++chat, `/start ${new URL((await issueTelegramLink(owner, customerId)).path).searchParams.get("start")}`);
    return chat;
  };
  return { ...t, owner, variantId, post, say, press, start };
}
type Store = Awaited<ReturnType<typeof openStore>>;

const firstDue = addMonthsClamped(businessDate(), 1);
async function debtor(store: Store, fullName: string) {
  const { id } = (await createCustomer(store.owner, { fullName, phone: "998900000092", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } }, true)) as { id: string };
  const sale = await completeSale(store.owner, {
    customerId: id,
    type: "installment",
    lines: [{ variantId: store.variantId, serial: null, qty: 1, discount: 0n }],
    idempotencyKey: randomUUID(),
    terms: { markup: 0n, downPayment: 0n, count: 3, firstDue, downMethod: "cash" },
  } as Parameters<typeof completeSale>[1]);
  await confirmAgreement(store.owner, sale.agreementId!, true);
  const [{ number }] = await adminQuery<{ number: number }>("select number from installment_agreements where id = $1", [sale.agreementId]);
  return { id, number: Number(number) };
}

// The model answers this, when what it is told and the check of the code let it.
const model = (text: string) =>
  callAi.mockImplementation(async (_task: string, _prompt: object, accept: (text: string) => boolean) => (accept(text) ? { ok: true, text, model: "test" } : { ok: false, error: "failed" }));
const told = () => plain((callAi.mock.calls.at(-1)![1] as { user: string }).user);

let store: Store;
beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string, init?: { body: string }) => {
    if (url.startsWith("https://api.telegram.org/file/")) return new Response(new Uint8Array([0xff, 0xd8, 0xff]));
    const method = /\/(\w+)$/.exec(url)![1];
    calls.push({ method, params: JSON.parse(init!.body) });
    if (method === "getFile" && noFile) return Response.json({ ok: false, description: "file is too big" }, { status: 400 });
    const result = { getMe: { id: Number(/bot(\d+)/.exec(url)![1]), username: "test_bot" }, getWebhookInfo: { url: "" }, sendMessage: { message_id: ++lastMessage }, getFile: { file_path: "photos/1.jpg", file_size: 3 } }[method] ?? true;
    return Response.json({ ok: true, result });
  });
  store = await openStore();
  await store.start();
});
afterAll(async () => {
  await adminQuery("update telegram_bots set token = null");
  vi.unstubAllGlobals();
});
beforeEach(() => {
  calls = [];
  noFile = false;
  callAi.mockReset();
});

describe("a customer's question", () => {
  it("is answered from their own figures, without a name, a cost or anybody else's debt", async () => {
    const other = await debtor(store, "Boshqayev Synthbek");
    const mine = await debtor(store, "Testova Synthia");
    const from = await store.start(mine.id);
    calls = [];
    model(`Qarzingiz 900 000 UZS. Keyingi toʻlov ${formatDate(firstDue)} kuni, 300 000 UZS. Telefon: {phone}`);
    const answer = await store.say(from, "Testova Synthia qancha qarz? Demofon narxi qancha?");
    expect(plain(answer.text)).toContain("300 000 soʻm. Telefon: +998 90 000 00 01\n\nJavobni AI yozdi.");
    expect(sentBy("sendChatAction")).toHaveLength(1);
    expect(told()).toContain(`№${mine.number}: whole debt left 900 000 UZS`);
    expect(told()).toContain("Price of Demofon 16 Pro 256GB Black: 900 000 UZS");
    for (const secret of ["Synth", "Boshqa", "777", `№${other.number}`, "000 00 01", "8600"]) expect(told()).not.toContain(secret);
    expect(await adminQuery("select actor_kind, actor_user_id, diff from audit_logs where action = 'assistant.customer' and object_id = $1", [mine.id])).toEqual([{ actor_kind: "customer", actor_user_id: null, diff: null }]);
  });

  it("asks no model about another customer, also one who shares a name", async () => {
    await debtor(store, "Nomdosh Birinchiyev");
    const mine = await debtor(store, "Nomdosh Ikkinchiyev");
    const from = await store.start(mine.id);
    model("Salom!");
    for (const question of ["Birinchiyev qancha qarz?", "Nomdosh Birinchiyevning qarzi qancha?"]) expect((await store.say(from, question)).text).toContain("oʻqimaydi");
    expect(callAi).not.toHaveBeenCalled();
    expect((await store.say(from, "Men Nomdosh, qarzim qancha?")).text).toContain("Salom!");
    expect(told()).toContain(`Men №${mine.number}, qarzim`);
  });

  it("gets the bot's own words when the model has no answer, invents a sum or promises something", async () => {
    const { id } = await debtor(store, "Asks For Time");
    const from = await store.start(id);
    for (const text of ["CALL", "Qarzingiz 950 000 UZS.", "Ha, sizga chegirma beramiz.", "Kartaga oʻtkazing: {karta}"]) {
      model(text);
      const answer = await store.say(from, "3 kun kechiktirsam boʻladimi?");
      expect(plain(answer.text)).toMatch(/^Bu yerdagi xabarlarni sotuvchi oʻqimaydi[^]*\+998 90 000 00 01[^]*Qoldi: 900 000 soʻm/);
    }
    expect(sentBy("sendMessage")).toEqual([]); // and the seller is told nothing
  });

  it("asks no model for a stranger, for \"Qarzim\", and after the day's allowance", async () => {
    await store.say(++chat, "iPhone necha pul?");
    const { id } = await debtor(store, "Asks A Lot");
    const from = await store.start(id);
    await store.say(from, "Qarzim");
    expect(callAi).not.toHaveBeenCalled();
    model("Salom!");
    for (let i = 0; i < CUSTOMER_QUESTIONS.person; i++) expect((await store.say(from, "Salom")).text).toContain("Salom!");
    expect((await store.say(from, "Salom")).text).toContain("oʻqimaydi");
    expect(callAi).toHaveBeenCalledTimes(CUSTOMER_QUESTIONS.person);
    // One store may not use up what all of them share.
    const next = await debtor(store, "Comes Later");
    const later = await store.start(next.id);
    await adminQuery("insert into audit_logs (tenant_id, actor_kind, action, object_type, object_id) select $1, 'customer', 'assistant.customer', 'customer', 'x' from generate_series(1, $2)", [store.tenantId, CUSTOMER_QUESTIONS.store]);
    expect((await store.say(later, "Salom")).text).toContain("oʻqimaydi");
  });
});

describe("the seller's question", () => {
  it("is answered as in the window, with the customer's name put back once", async () => {
    const own = await openStore();
    const { number } = await debtor(own, "Testova Synthia");
    const from = await own.start();
    model(`№${number}: 900 000 UZS qarz. №${number} hali kechikmagan.`);
    expect(plain((await own.say(from, "Synthia qancha qarz?")).text)).toBe(`№${number} (Testova Synthia): 900 000 UZS qarz. №${number} hali kechikmagan.`);
    expect(told()).not.toContain("Synthia");
    expect((await own.say(from, "/start")).text).toContain("yuk xatini rasmga olib");
    expect((await own.say(from, { voice: {} })).text).toContain("yuk xatini rasmga olib");
    for (let i = 1; i < QUESTIONS_A_DAY; i++) await adminQuery("insert into audit_logs (tenant_id, action, object_type, object_id, actor_user_id) values ($1, 'assistant.ask', 'tenant', 'x', $2)", [own.tenantId, own.userId]);
    expect((await own.say(from, "Savdo?")).text).toContain("savol tugadi");
    // Somebody who is not the seller any more gets no figures.
    await unlinkTelegram(own.owner);
    callAi.mockClear();
    expect((await own.say(from, "Bugun savdo qancha?")).text).toContain("sotuvchidan oling");
    expect(callAi).not.toHaveBeenCalled();
  });
});

describe("a photo of a supplier's document in the seller's chat", () => {
  const photo = { photo: [{ file_id: "small" }, { file_id: "large" }] };
  const row = (variant: string, price = "1 000 000", sum = "10 000 000") => ["Apple Demofon 17", variant, "Apple", "Smartfon", true, "10", price, sum];
  const paper = (rows: unknown[], sum: string | null, currency = "UZS") => model(JSON.stringify({ kind: "goods", currency, sum, rows }));
  const shelf = async (s: Store) => (await listProducts(s.owner)).flatMap((p) => p.variants.map((v) => [p.name, v.name, v.price, v.cost])).sort();

  it("becomes a list, and the button adds it once at the chosen markup", async () => {
    const own = await openStore();
    const from = await own.start();
    calls = [];
    paper([row("Black"), row("Blue"), ["Apple Demofon 16 Pro", "256GB Black", "Apple", "Smartfon", true, "1", "800 000", "900 000"]], "20 900 000");
    expect(await own.say(from, photo)).toEqual({});
    expect(calls.map((c) => c.method)).toEqual(["setWebhook", "sendMessage", "getFile", "editMessageText"]);
    expect(sentBy("setWebhook")[0]).toMatchObject({ allowed_updates: ["message", "callback_query"] });
    expect(sentBy("setWebhook")[0]).not.toHaveProperty("drop_pending_updates");
    expect(sentBy("getFile")).toEqual([{ file_id: "large" }]);
    const list = sentBy("editMessageText")[0];
    expect(plain(list.text)).toContain("1. Apple Demofon 17, Black\n10 dona, tannarxi 1 000 000, narxi 1 100 000");
    expect(plain(list.text)).toMatch(/3\. Apple Demofon 16 Pro, 256GB Black\n1 dona, tannarxi 800 000, narxi 900 000\n⚠️ Hisobi chiqmadi[^]*Doʻkonda bor/);
    expect(await shelf(own)).toHaveLength(1); // nothing is added by itself

    const id = list.message_id!;
    expect(await own.press(from + 1000, id, "add:10")).toEqual({}); // not the seller's chat
    const dearer = await own.press(from, id, "markup:20");
    expect(dearer).toMatchObject({ method: "editMessageText", message_id: id });
    expect(plain(dearer.text)).toContain("narxi 1 200 000");
    expect(dearer.reply_markup!.inline_keyboard.flat().map((b) => b.callback_data)).toContain("add:20");

    const done = await own.press(from, id, "add:20");
    expect(done.text).toMatch(/^✅ 2 xil mahsulot qoʻshildi\. 1 tasining narxi yangilandi\./);
    expect(done.reply_markup!.inline_keyboard[0][0].url).toContain(`/lock?next=/app/${own.slug}/products`);
    const after = [["Apple Demofon 17", "Black", 1_200_000n, 1_000_000n], ["Apple Demofon 17", "Blue", 1_200_000n, 1_000_000n], ["Demofon 16 Pro", "256GB Black", 900_000n, 800_000n]];
    expect(await shelf(own)).toEqual(after);

    calls = [];
    expect(await own.press(from, id, "add:30")).toEqual({});
    expect(sentBy("answerCallbackQuery")[0]).toMatchObject({ show_alert: true, text: expect.stringContaining("eskirgan") });
    expect(await shelf(own)).toEqual(after);
  });

  it("keeps the lists of an album apart, and forgets one that is called off", async () => {
    const own = await openStore();
    const from = await own.start();
    calls = [];
    paper([row("Black")], null);
    await Promise.all([own.say(from, photo), own.say(from, photo)]);
    const [first, second] = sentBy("editMessageText").map((m) => m.message_id!);
    expect((await own.press(from, first, "drop")).text).toContain("Bekor qilindi");
    expect(await own.press(from, first, "add:10")).toEqual({});
    expect((await own.press(from, second, "add:10")).text).toContain("qoʻshildi");
    expect(await shelf(own)).toHaveLength(2);
  });

  it("is read once when Telegram repeats the request", async () => {
    const own = await openStore();
    const from = await own.start();
    paper([row("Black")], null);
    const body = { update_id: ++update, message: { message_id: 1, ...photo, chat: { id: from, type: "private" } } };
    calls = [];
    await Promise.all([own.post(body), own.post(body)]);
    expect(callAi).toHaveBeenCalledTimes(1);
    expect(sentBy("sendMessage")).toHaveLength(1);
  });

  it("says why there is no button: dollars, no goods, no file, a model that failed", async () => {
    const own = await openStore();
    const from = await own.start();
    const shown = async () => {
      calls = [];
      await own.say(from, photo);
      const { text, reply_markup } = sentBy("editMessageText")[0];
      expect(reply_markup?.inline_keyboard.flat().some((b) => b.callback_data) ?? false).toBe(false);
      return text;
    };
    paper([row("Black", "900", "9 000")], "9 000", "USD");
    expect(await shown()).toContain("Narxlar soʻmda emas");
    paper([row("Black", "", "")], null);
    expect(await shown()).toContain("toʻliq oʻqilmadi");
    paper(Array.from({ length: 60 }, (_, i) => row(`Color ${i} ${"x".repeat(30)}`)), null);
    expect(await shown()).toContain("sigʻmaydi");
    model(JSON.stringify({ kind: "other", currency: null, sum: null, rows: [] }));
    expect(await shown()).toContain("koʻrinmadi");
    model("not json");
    expect(await shown()).toContain("oʻqib boʻlmadi");
    noFile = true;
    expect(await shown()).toContain("oʻqib boʻlmadi");
  });
});
