import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { addMonthsClamped, businessDate } from "@/lib/dates";
import { withCheckDigit } from "@/lib/imei";
import { pack, unpack } from "@/lib/wire";
import { accountOps, answerApp, sellerOps, storeOps } from "@/server/app-api";
import { auth } from "@/server/auth/auth";
import { createProduct, searchForSale } from "@/server/services/catalog";
import { confirmAgreement } from "@/server/services/agreements";
import { completeSale, getSale } from "@/server/services/sales";
import { createTenantForOwner } from "@/server/services/tenancy";
import { actor, uniqueSlug } from "../helpers";

// The mobile app's side of the site (D-057). Synthetic data only.

const password = "correct-horse-battery";
const PIN = "285714";
type Keys = { token?: string; pin?: string; slug?: string; cookie?: string; ip?: string };
let phones = 0;
const address = () => `198.51.100.${++phones}`; // sign-ins are counted by address; auth.test.ts has 203.0.113

async function ask(op: string, input: object = {}, { token, pin, slug, cookie, ip = "198.51.100.1" }: Keys = {}) {
  const headers = new Headers({ "content-type": "application/json", "x-forwarded-for": ip });
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (pin) headers.set("x-nasiya-pin", pin);
  if (cookie) headers.set("cookie", cookie);
  const r = await answerApp(op, new Request(`http://localhost:3000/api/m/${op}`, { method: "POST", headers, body: JSON.stringify({ slug, input }) }));
  return { status: r.status, body: unpack(await r.text()) as never as Record<string, never> };
}

// A seller with a store, an open cabinet and the keys an app would hold.
async function seller() {
  const email = `app-${randomUUID()}@example.test`;
  const { user } = await auth.api.signUpEmail({ body: { name: "Synthetic Owner", email, password } });
  const slug = uniqueSlug();
  await createTenantForOwner({ userId: user.id, storeName: "Synthetic Store", slug });
  const token: string = (await ask("signIn", { email, password }, { ip: address() })).body.token;
  const pin: string = (await ask("createPin", { pin: PIN, pinAgain: PIN }, { token })).body.token;
  return { email, userId: user.id, slug, token, pin };
}

let me: Awaited<ReturnType<typeof seller>>;
beforeAll(async () => {
  me = await seller();
});

it("carries sums and instants through JSON", () => {
  const value = { sum: 12_345_678_901_234_567n, at: new Date("2027-01-02T10:00:00Z"), day: "2027-01-02", none: null, list: [0n, "1", 2, true] };
  expect(unpack(pack(value))).toEqual(value);
  expect(unpack(pack(undefined))).toBeNull();
});

describe("who gets in", () => {
  it("signs in with the password and tells nothing about a wrong one", async () => {
    expect(await ask("signIn", { email: me.email, password: "wrong-password" })).toEqual({ status: 422, body: { error: "invalidCredentials" } });
    expect(await ask("signIn", { email: `no-${randomUUID()}@example.test`, password })).toEqual({ status: 422, body: { error: "invalidCredentials" } });
    expect(await ask("signIn", { email: "x", password })).toEqual({ status: 422, body: { fieldErrors: { email: "email" } } });
  });

  it("counts the guesses of a password", async () => {
    const ip = address();
    const guesses: string[] = [];
    for (let i = 0; i < 4; i++) guesses.push((await ask("signIn", { email: me.email, password: "wrong-password" }, { ip })).body.error);
    expect(guesses.at(-1)).toBe("tooManyRequests");
  });

  it("asks for the session, the code and the store before every operation", async () => {
    for (const op of Object.keys(storeOps)) {
      expect((await ask(op, {}, { slug: me.slug })).status, op).toBe(401);
      expect((await ask(op, {}, { slug: me.slug, token: me.token })).status, op).toBe(423);
      expect((await ask(op, {}, { slug: me.slug, token: me.token, pin: "x" })).status, op).toBe(423);
    }
    for (const op of Object.keys(sellerOps)) expect((await ask(op)).status, op).toBe(401);
    for (const op of Object.keys(accountOps)) {
      expect((await ask(op)).status, op).toBe(401);
      expect((await ask(op, {}, { token: me.token })).status, op).toBe(423);
    }
    expect((await ask("customers", {}, { ...me, slug: undefined })).status).toBe(404);
    expect((await ask("toString", {}, me)).status).toBe(404);
  });

  it("does not take the browser's cookie, a changed token or another seller's store", async () => {
    const cookie = `${(await auth.$context).authCookies.sessionToken.name}=${me.token}`;
    expect((await ask("session", {}, { cookie })).status).toBe(401);
    expect((await ask("session", {}, { token: `x${me.token}` })).status).toBe(401);
    const other = await seller();
    expect((await ask("customers", {}, { ...me, slug: other.slug })).status).toBe(404);
  });

  it("names the store only once the cabinet is open, and closes it again", async () => {
    const own = await seller();
    expect((await ask("session", {}, { token: own.token })).body).toMatchObject({ pin: "locked", stores: [] });
    expect((await ask("session", {}, own)).body).toMatchObject({ pin: "open", stores: [{ name: "Synthetic Store", slug: own.slug }] });
    await ask("lock", {}, own);
    expect((await ask("customers", {}, own)).status).toBe(423);
    expect((await ask("openPin", { currentPin: "000000" }, own)).body).toEqual({ error: "wrongPin" });
    const pin: string = (await ask("openPin", { currentPin: PIN }, own)).body.token;
    expect((await ask("customers", {}, { ...own, pin })).status).toBe(200);
    await ask("signOut", {}, own);
    expect((await ask("session", {}, { ...own, pin })).status).toBe(401);
  });
});

it("takes a payment from the list of debts to the receipt, once", async () => {
  const owner = await actor(me.userId, me.slug);
  await createProduct(owner, { name: "Synthetic Phone", brand: null, category: null, isSerialized: true, warrantyMonths: 12 }, { name: "128GB", sku: "SP-128", barcode: null, price: 3_000_000n, cost: 2_400_000n });
  const [variant] = await searchForSale(owner, "SP-128");
  const form = { fullName: "Synthetic Customer", phone: "90 000 00 01", phone2: "", address: "", notes: "", consentTelegram: "on" };
  const customerId: string = (await ask("createCustomer", form, me)).body.id;
  expect((await ask("createCustomer", form, me)).body).toMatchObject({ error: "duplicatePhone", data: [{ id: customerId }] });

  const sale = await completeSale(owner, {
    type: "installment",
    customerId,
    lines: [{ variantId: variant.variantId, serial: withCheckDigit("350000000000001".slice(0, 14)), qty: 1, discount: 0n }],
    idempotencyKey: randomUUID().replaceAll("-", ""),
    terms: { markup: 600_000n, downPayment: 600_000n, count: 6, firstDue: addMonthsClamped(businessDate(), 1), downMethod: "cash" },
  });
  const agreementId = (await getSale(owner, sale.id)).agreement!.id;
  const before = (await ask("agreement", { id: agreementId }, me)).body as unknown as Awaited<ReturnType<typeof storeOps.agreement.run>>;
  if (before.agreement.status === "pending") await confirmAgreement(owner, agreementId, true);
  expect(before.remaining).toBe(3_000_000n);

  const pay = { agreementId, amount: "500 000", method: "cash", reference: "", note: "", idempotencyKey: randomUUID().replaceAll("-", "") };
  expect((await ask("recordPayment", { ...pay, amount: "0" }, me)).body).toEqual({ fieldErrors: { amount: "amount" } });
  const [first, again] = [await ask("recordPayment", pay, me), await ask("recordPayment", pay, me)];
  expect(again.body.id).toBe(first.body.id);
  const after = (await ask("agreement", { id: agreementId }, me)).body as unknown as typeof before;
  expect(after.remaining).toBe(2_500_000n);
  expect(after.payments[0].receivedAt).toBeInstanceOf(Date);

  const today = (await ask("today", {}, me)).body as unknown as Awaited<ReturnType<typeof storeOps.today.run>>;
  expect(today.collected).toBe(1_100_000n); // with the down payment
  const customer = (await ask("customer", { id: customerId }, me)).body;
  expect(customer).toMatchObject({ telegram: false, consent: { telegram: true, sms: false } });
  expect(customer).not.toHaveProperty("telegramChatId");

  expect((await ask("reversePayment", { id: first.body.id, reason: "Synthetic mistake" }, me)).status).toBe(200);
  expect((await ask("payment", { id: first.body.id }, me)).body).toMatchObject({ reversed: true, remaining: 3_000_000n });
  expect((await ask("payment", { id: randomUUID() }, me)).body).toEqual({ error: "notFound" });
});

it("sells from the search to the receipt, once, and takes goods back", async () => {
  type Result<K extends keyof typeof storeOps> = Awaited<ReturnType<(typeof storeOps)[K]["run"]>>;
  const own = await seller();
  const owner = await actor(own.userId, own.slug);
  const get = async <K extends keyof typeof storeOps>(op: K, input: object) => (await ask(op, input, own)).body as unknown as Result<K>;
  const product = { brand: null, category: null, warrantyMonths: 12 };
  await createProduct(owner, { ...product, name: "Synthetic Phone", isSerialized: true }, { name: "256GB", sku: "SELL-P", barcode: null, price: 3_000_000n, cost: 2_400_000n });
  await createProduct(owner, { ...product, name: "Synthetic Case", isSerialized: false }, { name: "", sku: "SELL-C", barcode: null, price: 50_000n, cost: 20_000n });
  const [phone] = await get("goods", { q: "SELL-P" });
  const [cover] = await get("goods", { q: "SELL-C" });
  expect(phone).toMatchObject({ isSerialized: true, price: "3000000" });

  const key = () => randomUUID().replaceAll("-", "");
  const device = { variantId: phone.variantId, serial: withCheckDigit("35000000000077"), qty: 1, discount: "0" };
  const cash = { customerId: null, type: "cash", method: "card", terms: null, idempotencyKey: key(), lines: [device, { variantId: cover.variantId, serial: null, qty: 2, discount: "0" }] };
  expect((await ask("sell", { ...cash, lines: [{ ...device, serial: "" }] }, own)).body).toEqual({ error: "serialRequired" });
  const { id } = await get("sell", cash);
  expect(await get("sell", cash)).toMatchObject({ id, replay: true });
  const sale = await get("sale", { id });
  expect(sale.sale).toMatchObject({ total: 3_100_000n, method: "card", status: "completed" });
  const day = businessDate();
  expect(await get("sales", { from: day, to: day })).toMatchObject([{ id, total: 3_100_000n }]);

  // The same device again: refused with the earlier sale, until the seller says that it came back.
  const again = { ...cash, idempotencyKey: key(), lines: [device] };
  expect((await ask("sell", again, own)).body).toMatchObject({ error: "serialSold", data: [{ serial: device.serial, saleId: id }] });
  expect((await ask("sell", { ...again, resold: [device.serial] }, own)).status).toBe(200);

  const back = sale.lines.find((l) => l.serial)!;
  expect((await ask("returnSale", { id, itemIds: [], reason: "Synthetic reason" }, own)).body).toEqual({ fieldErrors: { itemIds: "itemIds" } });
  expect(await get("returnSale", { id, itemIds: [back.id], reason: "Synthetic reason" })).toMatchObject({ amount: 3_000_000n });
  expect((await get("sale", { id })).sale.status).toBe("partially_returned");

  // In instalments: what was quoted is what is agreed, and it is cancelled only while nothing is paid.
  const { id: customerId } = await get("createCustomer", { fullName: "Synthetic Buyer", phone: "90 000 00 02", phone2: "", address: "", notes: "" });
  const terms = { markup: "20000", downPayment: "0", count: 2, firstDue: addMonthsClamped(day, 1) };
  const quote = await get("quote", { cashPrice: "100000", ...terms });
  expect(quote).toMatchObject({ blocked: false, calc: { total: 120_000n } });
  const lines = [{ variantId: cover.variantId, serial: null, qty: 2, discount: "0" }];
  const sold = await get("sell", { customerId, type: "installment", method: "cash", lines, idempotencyKey: key(), terms: { ...terms, downMethod: "cash" } });
  const agreement = await get("agreement", { id: sold.agreementId! });
  expect(agreement.schedule.map((i) => i.amount)).toEqual(quote.calc.items.map((i) => i.amount));
  expect((await ask("returnSale", { id: sold.id, itemIds: [randomUUID()], reason: "Synthetic reason" }, own)).body).toEqual({ error: "returnInstallment" });
  expect((await ask("cancelSale", { id: sold.id, reason: "Synthetic reason" }, own)).status).toBe(200);
  expect((await get("sale", { id: sold.id })).sale.status).toBe("cancelled");

  const paid = await get("sell", { customerId, type: "installment", method: "cash", lines, idempotencyKey: key(), terms: { ...terms, downPayment: "20000", downMethod: "cash" } });
  expect((await ask("cancelSale", { id: paid.id, reason: "Synthetic reason" }, own)).body).toEqual({ error: "paymentsExist" });
});

type Result<K extends keyof typeof storeOps> = Awaited<ReturnType<(typeof storeOps)[K]["run"]>>;
const getter = (own: Keys) => async <K extends keyof typeof storeOps>(op: K, input: object = {}) => {
  const { status, body } = await ask(op, input, own);
  expect(status, `${op}: ${JSON.stringify(body, (_, v) => (typeof v === "bigint" ? String(v) : v))}`).toBe(200);
  return body as unknown as Result<K>;
};
const key = () => randomUUID().replaceAll("-", "");

it("keeps the catalogue: a product, its variants, and goods off a document", async () => {
  const own = await seller();
  const get = getter(own);
  const variant = { variantName: "128GB", sku: "APP-1", barcode: "", price: "3 000 000", cost: "2400000" };
  const form = { productName: "Synthetic Phone", brand: "Synthetic", category: "", isSerialized: "on", warrantyMonths: "12", ...variant };
  expect((await ask("createProduct", { ...form, productName: "", price: "x" }, own)).body).toEqual({ fieldErrors: { productName: "productName", price: "price" } });
  const { id } = await get("createProduct", form);
  expect((await ask("createProduct", form, own)).body).toEqual({ error: "skuTaken" });
  await get("addVariant", { ...variant, productId: id, variantName: "256GB", sku: "APP-2", isActive: "on" });
  const { product, variants } = await get("product", { id });
  expect(product).toMatchObject({ name: "Synthetic Phone", isSerialized: true, warrantyMonths: 12, isActive: true });
  const second = variants.find((v) => v.sku === "APP-2")!;
  await get("updateVariant", { ...variant, id: second.id, variantName: "256GB", sku: "APP-2", price: "3500000", isActive: "" });
  await get("updateProduct", { ...form, id, productName: "Synthetic Phone 2", isActive: "on" });
  expect(await get("products", { q: "Phone 2" })).toMatchObject([{ id, name: "Synthetic Phone 2" }]);
  expect((await get("product", { id })).variants.find((v) => v.sku === "APP-2")).toMatchObject({ price: 3_500_000n, isActive: false });
  const other = await seller();
  expect((await ask("product", { id }, other)).body).toEqual({ error: "notFound" });

  const goods = [{ product: "Synthetic Case", variant: "", brand: null, category: null, serial: false, price: "50000", cost: "30000" }];
  expect(await get("addGoods", { goods })).toEqual({ added: 1, updated: 0 });
  expect((await ask("addGoods", { goods: [] }, own)).body).toEqual({ fieldErrors: { goods: "goods" } });
  // Only a JPEG goes to the AI.
  expect(await get("readGoods", { jpeg: Buffer.from("not a photo").toString("base64") })).toEqual({ error: "failed" });
  expect(await get("readReceipt", { jpeg: "" })).toEqual({ error: "failed" });
});

it("looks after a customer: links, balance, one profile of two, and the end", async () => {
  const own = await seller();
  const get = getter(own);
  const owner = await actor(own.userId, own.slug);
  await createProduct(owner, { name: "Synthetic Case", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "CASE", barcode: null, price: 100_000n, cost: 20_000n });
  const [cover] = await searchForSale(owner, "CASE");
  const form = { fullName: "Synthetic Customer", phone: "90 000 00 11", phone2: "", address: "", notes: "" };
  const { id } = (await get("createCustomer", form)) as { id: string };
  const twin = (await get("createCustomer", { ...form, fullName: "Synthetic Twin", confirmDuplicate: "on" })) as { id: string };
  expect((await get("duplicates"))[0].map((c) => c.id).sort()).toEqual([id, twin.id].sort());

  expect((await get("portalLink", { id })).path).toMatch(new RegExp(`^/p/${own.slug}/`));
  await get("revokePortal", { id });
  expect(await get("customer", { id })).toMatchObject({ bot: false, telegram: false });
  expect((await ask("telegramLink", { id }, own)).body).toEqual({ error: "telegramOff" });
  await get("unlinkTelegram", { id });

  // Paid more than was owed: the rest is the customer's, and is given back once.
  const terms = { markup: "0", downPayment: "0", count: 2, firstDue: addMonthsClamped(businessDate(), 1), downMethod: "cash" };
  const sold = await get("sell", { customerId: twin.id, type: "installment", method: "cash", terms, idempotencyKey: key(), lines: [{ variantId: cover.variantId, serial: null, qty: 1, discount: "0" }] });
  if ((await get("agreement", { id: sold.agreementId! })).agreement.status === "pending") await get("confirmAgreement", { id: sold.agreementId!, warningsExplained: "on" });
  const paid = await get("recordPayment", { agreementId: sold.agreementId!, amount: "130000", method: "card", reference: "", note: "", idempotencyKey: key() });
  const day = businessDate();
  expect(await get("payments", { from: day, to: day, unreconciled: true })).toMatchObject([{ id: paid.id, reconciled: false }]);
  await get("reconcile", { paymentIds: [paid.id], statementRef: "SYN-1" });
  expect(await get("payments", { from: day, to: day, unreconciled: true })).toEqual([]);

  await get("mergeCustomer", { id: twin.id, intoId: id });
  expect(await get("customer", { id })).toMatchObject({ credit: 30_000n });
  expect((await ask("deleteCustomer", { id }, own)).body).toEqual({ error: "customerHasCredit" });
  const back = { customerId: id, amount: "30000", method: "cash", reason: "Synthetic reason", idempotencyKey: key() };
  await get("refund", back);
  await get("refund", back);
  expect(await get("customer", { id })).toMatchObject({ credit: 0n });

  const [sales, money, debt] = [await get("salesReport", { from: day, to: day }), await get("paymentsReport", { from: day, to: day }), await get("debtReport")];
  expect(sales).toMatchObject({ count: 1, net: 100_000n, margin: 80_000n });
  expect(sales.quarters).toHaveLength(2);
  expect(money).toMatchObject({ total: 130_000n, refunded: 30_000n });
  expect(debt).toMatchObject({ receivable: 0n, worst: [], card: "" });
  expect((await get("calendar", { first: day })).today).toBe(day);
  expect(await get("recent")).toMatchObject({ sales: [{ id: sold.id }], payments: [{ id: paid.id }] });
  expect((await get("export", { kind: "payments", from: day, to: day })).csv).toContain("Synthetic Customer");
  expect((await ask("salesReport", { from: "2020-01-01", to: day }, own)).status).toBe(422);

  expect(await get("deleteCustomer", { id })).toEqual({ erased: false });
  expect(await get("customers")).toEqual([]);
});

it("changes the store's settings, the code and the password, and opens another store", async () => {
  const own = await seller();
  const get = getter(own);
  const before = await get("settings");
  expect(before).toMatchObject({ name: "Synthetic Store", reminders: false });
  expect(before.bot).toBeFalsy();
  expect(before.cap).toBe(before.bhm * 250n);
  const form = { storeName: "Synthetic Store 2", storePhone: "", storeAddress: "", telegram: "", roundingUnit: "500", discountLimitPercent: "7", pq294Mode: "block", reminders: "on", card: "" };
  expect((await ask("saveSettings", { ...form, card: "8600 0000 0000 0001" }, own)).body).toEqual({ fieldErrors: { card: "card" } });
  await get("saveSettings", form);
  expect(await get("settings")).toMatchObject({ name: "Synthetic Store 2", roundingUnit: 500, discountLimitPercent: 7, pq294Mode: "block", reminders: true });
  expect((await ask("connectBot", { botToken: "x" }, own)).body).toEqual({ fieldErrors: { botToken: "botToken" } });
  // No AI is connected in tests.
  expect(await get("assistant", { question: "Synthetic question?", locale: "uz" })).toMatchObject({ error: "off" });

  expect((await ask("changePin", { currentPin: "000000", pin: "synthetic-2", pinAgain: "synthetic-2" }, own)).body).toEqual({ error: "wrongPin" });
  expect((await ask("changePin", { currentPin: PIN, pin: "synthetic-2", pinAgain: "synthetic-2" }, own)).status).toBe(200);
  expect((await ask("customers", {}, own)).status).toBe(200);

  const other: string = (await ask("signIn", { email: own.email, password }, { ip: address() })).body.token;
  const change = { currentPassword: password, password: "another-horse-battery" };
  const ip = address();
  expect((await ask("changePassword", { ...change, currentPassword: "wrong-password" }, { ...own, ip })).body).toEqual({ error: "wrongPassword" });
  const next = (await ask("changePassword", change, { ...own, ip })).body as unknown as { token: string; pin: string };
  expect((await ask("customers", {}, { slug: own.slug, ...next })).status).toBe(200);
  for (const token of [own.token, other]) expect((await ask("session", {}, { token })).status).toBe(401);

  const slug = uniqueSlug();
  expect((await ask("createStore", { storeName: "Synthetic Second", slug: own.slug }, { ...next })).body).toEqual({ error: "slugTaken" });
  expect((await ask("createStore", { storeName: "Synthetic Second", slug }, { ...next })).status).toBe(200);
  expect((await ask("session", {}, next)).body.stores).toHaveLength(2);
});

it("signs a new seller up, and answers alike about a known and an unknown address", async () => {
  const email = `app-${randomUUID()}@example.test`;
  const signed = (await ask("signUp", { name: "Synthetic Owner", email, password }, { ip: address() })).body as unknown as { token: string };
  expect((await ask("session", {}, signed)).body).toMatchObject({ email, pin: "none" });
  expect((await ask("signUp", { name: "Synthetic Owner", email, password }, { ip: address() })).body).toEqual({ error: "signUpFailed" });
  const ip = address();
  const [known, unknown] = [await ask("resetPassword", { email }, { ip }), await ask("resetPassword", { email: `no-${email}` }, { ip })];
  expect(known).toEqual({ status: 200, body: null });
  expect(unknown).toEqual(known);
});
