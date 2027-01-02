import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { addDays, addMonthsClamped, businessDate } from "@/lib/dates";
import {
  botInput, changePasswordInput, changePinInput, confirmInput, customerInput, fieldErrorsOf, goodsInput, isoDate, mergeInput, newPinInput, openPinInput, paymentInput, productEditInput,
  productInput, quoteInput, reasonInput, reconcileInput, refundInput, resetRequestInput, returnInput, saleInput, signInInput, signUpInput, storeInput, storeSettingsInput, variantInput,
} from "@/lib/validation";
import { pack } from "@/lib/wire";
import { auth } from "@/server/auth/auth";
import { changePin, createPin, lockSession, openWithPin, pinState, sendPinReset, unlockSession } from "@/server/auth/pin";
import { isJpeg, MAX_BYTES } from "@/server/photo";
import { confirmAgreement, getAgreement, setDisputed } from "@/server/services/agreements";
import { askAssistant } from "@/server/services/assistant";
import { addVariant, createProduct, getProduct, listProducts, searchForSale, updateProduct, updateVariant } from "@/server/services/catalog";
import { inTenant, ServiceError } from "@/server/services/context";
import { createCustomer, type CustomerInput, deleteCustomer, duplicateGroups, getCustomer, listCustomers, mergeCustomers, updateCustomer } from "@/server/services/customers";
import { addGoods, readGoodsPhoto } from "@/server/services/goods";
import { getPayment, listPayments, recordPayment, refundCredit, reversePayment, setReconciled } from "@/server/services/payments";
import { issuePortalLink, revokePortalLinks } from "@/server/services/portal";
import { readReceiptPhoto } from "@/server/services/receipt";
import { remind } from "@/server/services/reminders";
import { collectionsReport, dashboard, dueCalendar, exportCsv, EXPORTS, quarterReport, receivablesReport, salesReport } from "@/server/services/reports";
import { cancelInstallmentSale, completeSale, getSale, listSales, quoteInstallment, returnSaleLines } from "@/server/services/sales";
import { getStoreSettings, pq294Rules, updateStoreSettings } from "@/server/services/settings";
import { botStatus, connectBot, disconnectBot, issueTelegramLink, unlinkTelegram } from "@/server/services/telegram";
import { createTenantForOwner, getMembership, listMyTenants, type Membership, SlugTakenError } from "@/server/services/tenancy";

// What the mobile app can ask for (DECISIONS D-057), each one a service that the pages use too. An app on somebody's
// phone is not updated with the site: add fields and operations, do not rename or remove them.

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;
type Visitor = { session: Session; cookie: string; pin: string | undefined; request: Request };

const op =
  <Who>() =>
  <S extends z.ZodType, O>(input: S, run: (who: Who, input: z.output<S>) => Promise<O>) => ({ input, run });
const inStore = op<Membership>();
const signedIn = op<Visitor>();
const none = z.object({});
const one = z.object({ id: z.uuid() });
// The reports read every day of it, so it has an end (lib/validation.ts dateRange).
const period = z.object({ from: isoDate, to: isoDate }).refine(({ from, to }) => from <= to && from >= addMonthsClamped(to, -12), { path: ["from"] });

const toCustomer = ({ consentTelegram, consentSms, fullName, phone, phone2, address, notes }: z.output<typeof customerInput>): CustomerInput => ({ fullName, phone, phone2, address, notes, consent: { telegram: consentTelegram, sms: consentSms } });

const toProduct = (d: Pick<z.output<typeof productInput>, "productName" | "brand" | "category" | "isSerialized" | "warrantyMonths">) => ({ name: d.productName, brand: d.brand, category: d.category, isSerialized: d.isSerialized, warrantyMonths: d.warrantyMonths });
const toVariant = (d: Pick<z.output<typeof variantInput>, "variantName" | "sku" | "barcode" | "price" | "cost">) => ({ name: d.variantName, sku: d.sku, barcode: d.barcode, price: d.price, cost: d.cost });

// What the AI answers, or that today's questions are used up: the app shows both in the same place.
const limited = <O>(answer: Promise<O>) =>
  answer.catch((e) => {
    if (e instanceof ServiceError) return { error: "limit" as const };
    throw e;
  });
// A photo comes as text, since everything between the app and the site is JSON.
const ofPhoto = <O>(read: (actor: Membership, jpeg: Uint8Array) => Promise<O>) =>
  inStore(z.object({ jpeg: z.string().max(Math.ceil(MAX_BYTES / 3) * 4) }), async (actor, input) => {
    const jpeg = new Uint8Array(Buffer.from(input.jpeg, "base64"));
    return isJpeg(jpeg) ? limited(read(actor, jpeg)) : { error: "failed" as const };
  });

// Behind the seller's code and the membership, like every page of the cabinet.
export const storeOps = {
  today: inStore(none, async (actor) => {
    const [figures, calendar, { card }] = await Promise.all([dashboard(actor), dueCalendar(actor), getStoreSettings(actor)]);
    return { ...figures, due: calendar.agreements, card };
  }),
  remind: inStore(one, (actor, { id }) => remind(actor, id)),
  recent: inStore(none, async (actor) => {
    const week = { from: addDays(businessDate(), -6), to: businessDate(), limit: 5 };
    const [sales, payments] = await Promise.all([listSales(actor, week), listPayments(actor, week)]);
    return { sales, payments };
  }),
  calendar: inStore(z.object({ first: isoDate.optional() }), (actor, { first }) => dueCalendar(actor, first)),

  customers: inStore(z.object({ q: z.string().max(100).optional() }), listCustomers),
  customer: inStore(one, async (actor, { id }) => {
    const [{ telegramChatId, ...customer }, bot] = await Promise.all([getCustomer(actor, id), botStatus(actor)]);
    return { ...customer, telegram: telegramChatId !== null, bot: !!bot };
  }),
  createCustomer: inStore(customerInput, async (actor, input) => {
    const result = await createCustomer(actor, toCustomer(input), input.confirmDuplicate);
    if ("duplicates" in result) throw new ServiceError("duplicatePhone", result.duplicates);
    return result;
  }),
  updateCustomer: inStore(customerInput.extend(one.shape), (actor, input) => updateCustomer(actor, input.id, toCustomer(input))),
  duplicates: inStore(none, duplicateGroups),
  mergeCustomer: inStore(mergeInput.extend(one.shape), (actor, input) => mergeCustomers(actor, input.id, input.intoId)),
  deleteCustomer: inStore(one, (actor, { id }) => deleteCustomer(actor, id)),
  refund: inStore(refundInput.extend({ customerId: z.uuid() }), refundCredit),
  portalLink: inStore(one, (actor, { id }) => issuePortalLink(actor, id)),
  revokePortal: inStore(one, (actor, { id }) => revokePortalLinks(actor, id)),
  // Of a customer or, without one, of the seller's own chat.
  telegramLink: inStore(one.partial(), (actor, { id }) => issueTelegramLink(actor, id)),
  unlinkTelegram: inStore(one.partial(), (actor, { id }) => unlinkTelegram(actor, id)),

  agreement: inStore(one, async (actor, { id }) => {
    const [agreement, { card }] = await Promise.all([getAgreement(actor, id), getStoreSettings(actor)]);
    return { ...agreement, card }; // the card goes into a reminder by SMS
  }),
  confirmAgreement: inStore(confirmInput.extend(one.shape), (actor, input) => confirmAgreement(actor, input.id, input.warningsExplained)),
  setDisputed: inStore(one.extend({ disputed: z.boolean() }), (actor, input) => setDisputed(actor, input.id, input.disputed)),

  payments: inStore(z.object({ from: isoDate, to: isoDate, unreconciled: z.boolean().optional() }), listPayments),
  payment: inStore(one, (actor, { id }) => getPayment(actor, id)),
  recordPayment: inStore(paymentInput.extend({ agreementId: z.uuid() }), recordPayment),
  reversePayment: inStore(reasonInput.extend(one.shape), (actor, input) => reversePayment(actor, input.id, input.reason)),

  reconcile: inStore(reconcileInput, (actor, input) => setReconciled(actor, input.paymentIds, input.statementRef, true)),

  goods: inStore(z.object({ q: z.string().max(100) }), (actor, { q }) => searchForSale(actor, q)),
  quote: inStore(quoteInput, quoteInstallment),
  // A device that was sold before is refused with the earlier sales, and sold once they come back in `resold`.
  sell: inStore(saleInput, (actor, { terms, ...sale }) => completeSale(actor, { ...sale, terms: terms ?? undefined })),
  sales: inStore(z.object({ from: isoDate, to: isoDate }), listSales),
  sale: inStore(one, (actor, { id }) => getSale(actor, id)),
  returnSale: inStore(returnInput.extend(one.shape), (actor, input) => returnSaleLines(actor, input.id, input.itemIds, input.reason)),
  cancelSale: inStore(reasonInput.extend(one.shape), (actor, input) => cancelInstallmentSale(actor, input.id, input.reason)),

  products: inStore(z.object({ q: z.string().max(100).optional() }), listProducts),
  product: inStore(one, (actor, { id }) => getProduct(actor, id)),
  createProduct: inStore(productInput, (actor, input) => createProduct(actor, toProduct(input), toVariant(input))),
  updateProduct: inStore(productEditInput.extend(one.shape), (actor, input) => updateProduct(actor, input.id, { ...toProduct(input), isActive: input.isActive })),
  addVariant: inStore(variantInput.extend({ productId: z.uuid() }), (actor, input) => addVariant(actor, input.productId, toVariant(input))),
  updateVariant: inStore(variantInput.extend(one.shape), (actor, input) => updateVariant(actor, input.id, { ...toVariant(input), isActive: input.isActive })),

  salesReport: inStore(period, async (actor, { from, to }) => {
    const [report, quarters] = await Promise.all([salesReport(actor, from, to), quarterReport(actor)]);
    return { ...report, quarters };
  }),
  paymentsReport: inStore(period, (actor, { from, to }) => collectionsReport(actor, from, to)),
  debtReport: inStore(none, async (actor) => {
    const [report, { card }] = await Promise.all([receivablesReport(actor), getStoreSettings(actor)]);
    return { ...report, card };
  }),
  export: inStore(period.safeExtend({ kind: z.enum(EXPORTS) }), (actor, { kind, from, to }) => exportCsv(actor, kind, from, to)),

  settings: inStore(none, async (actor) => {
    const [settings, bot, rules] = await Promise.all([getStoreSettings(actor), botStatus(actor), inTenant(actor, (tx) => pq294Rules(tx, businessDate()))]);
    return { ...settings, name: actor.tenant.name, bot, bhm: rules.bhm, cap: rules.bhm * BigInt(rules.maxBhm) };
  }),
  saveSettings: inStore(storeSettingsInput, (actor, { storeName, storePhone, storeAddress, ...rules }) => updateStoreSettings(actor, { name: storeName, phone: storePhone, address: storeAddress, ...rules })),
  connectBot: inStore(botInput, (actor, { botToken }) => connectBot(actor, botToken)),
  disconnectBot: inStore(none, (actor) => disconnectBot(actor)),

  assistant: inStore(z.object({ question: z.string().trim().min(1).max(300), locale: z.enum(["uz", "ru"]) }), (actor, { question, locale }) => limited(askAssistant(actor, question, locale))),
  readReceipt: ofPhoto(readReceiptPhoto),
  readGoods: ofPhoto(readGoodsPhoto),
  addGoods: inStore(z.object({ goods: goodsInput }), (actor, { goods }) => addGoods(actor, goods)),
};

const tokenOr = (r: { token: string } | { error: string }) => {
  if ("error" in r) throw new ServiceError(r.error);
  return r;
};

// Of a signed-in seller whose cabinet may still be closed.
export const sellerOps = {
  session: signedIn(none, async ({ session, pin }) => {
    const state = await pinState(session, pin);
    // The code comes before anything of the store, its name included.
    return { name: session.user.name, email: session.user.email, pin: state, stores: state === "open" ? await listMyTenants(session.user.id) : [] };
  }),
  openPin: signedIn(openPinInput, async ({ session }, { currentPin }) => tokenOr(await openWithPin(session, currentPin))),
  createPin: signedIn(newPinInput, async ({ session }, { pin }) => {
    const token = await createPin(session, pin);
    return tokenOr(token ? { token } : { error: "badRequest" }); // chosen in the meantime on another device
  }),
  forgotPin: signedIn(none, async ({ session }) => {
    if (!(await sendPinReset(session))) throw new ServiceError("pinLetterSent");
  }),
  lock: signedIn(none, ({ session }) => lockSession(session.session.id)),
  signOut: signedIn(none, async ({ cookie }) => {
    await auth.api.signOut({ headers: new Headers({ cookie }) });
  }),
};

// Of a seller whose cabinet is open, whatever the store.
export const accountOps = {
  createStore: signedIn(storeInput, async ({ session }, input) => {
    try {
      return await createTenantForOwner({ userId: session.user.id, ...input });
    } catch (e) {
      throw e instanceof SlugTakenError ? new ServiceError("slugTaken") : e;
    }
  }),
  changePin: signedIn(changePinInput, async ({ session }, { currentPin, pin }) => {
    const error = await changePin(session, currentPin, pin);
    if (error) throw new ServiceError(error);
  }),
  // Every session ends, this one too; the new one comes back with its cabinet open.
  changePassword: signedIn(changePasswordInput, async ({ cookie, request }, { currentPassword, password }) => {
    if (password === currentPassword) throw new ServiceError("samePassword");
    const r = await askAuth(request, "change-password", { currentPassword, newPassword: password, revokeOtherSessions: true }, cookie);
    const token = await tokenOf(r);
    const next = token && (await auth.api.getSession({ headers: new Headers({ cookie: `${await cookieName()}=${token}` }) }));
    if (next) return { token, pin: await unlockSession(next.session.id) };
    const { code } = (await r.json().catch(() => ({}))) as { code?: string };
    throw new ServiceError(code === "CREDENTIAL_ACCOUNT_NOT_FOUND" ? "noPassword" : r.status === 429 ? "tooManyRequests" : "wrongPassword");
  }),
};

// A phone has no browser to keep the session's cookie, so the app keeps its value and sends it in a header. A request
// with the cookie alone is refused: another site could make the browser send one.
const cookieName = async () => (await auth.$context).authCookies.sessionToken.name;

async function visitor(request: Request): Promise<Visitor | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer ([\w.%~+/=-]+)$/)?.[1];
  if (!token) return null;
  const cookie = `${await cookieName()}=${token}`;
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  return session && { session, cookie, pin: request.headers.get("x-nasiya-pin") ?? undefined, request };
}

// Through the handler and not auth.api: only requests to it are counted against guessing (server/auth/auth.ts).
function askAuth(request: Request, path: string, body: object, cookie?: string) {
  const headers = new Headers({ "content-type": "application/json" });
  for (const name of ["cf-connecting-ip", "x-forwarded-for", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // The handler wants to know which site a cookie comes from: this one, as the app's token has been checked already.
  if (cookie) {
    headers.set("cookie", cookie);
    headers.set("origin", new URL(env.BETTER_AUTH_URL).origin);
  }
  return auth.handler(new Request(`${env.BETTER_AUTH_URL}/api/auth/${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
}
async function tokenOf(r: Response) {
  const start = `${await cookieName()}=`;
  const cookie = r.ok ? r.headers.getSetCookie().find((c) => c.startsWith(start)) : undefined;
  return cookie?.slice(start.length).split(";")[0] || null;
}

async function signIn(request: Request, input: z.output<typeof signInInput>) {
  const ask = (path: string, body: object) => askAuth(request, path, body);
  const r = await ask("sign-in/email", { ...input, rememberMe: true });
  const token = await tokenOf(r);
  if (token) return { token };
  const { code } = (await r.json().catch(() => ({}))) as { code?: string };
  if (code === "EMAIL_NOT_VERIFIED") {
    const again = await ask("send-verification-email", { email: input.email, callbackURL: "/app" });
    throw new ServiceError(again.ok ? "emailNotVerified" : "tooManyRequests");
  }
  throw new ServiceError(r.status === 429 ? "tooManyRequests" : r.status === 401 ? "invalidCredentials" : "badRequest");
}

// Nobody is signed in yet.
export const visitorOps = {
  signIn: op<Request>()(signInInput, signIn),
  // No token: the address is confirmed first, by the letter that has just been sent.
  signUp: op<Request>()(signUpInput.pick({ name: true, email: true, password: true }), async (request, input) => {
    const r = await askAuth(request, "sign-up/email", { ...input, callbackURL: "/app" });
    if (!r.ok) throw new ServiceError(r.status === 429 ? "tooManyRequests" : "signUpFailed");
    return { token: await tokenOf(r) };
  }),
  // The same answer whether or not there is such an account.
  resetPassword: op<Request>()(resetRequestInput, async (request, { email }) => {
    const r = await askAuth(request, "request-password-reset", { email, redirectTo: "/reset-password" });
    if (r.status === 429) throw new ServiceError("tooManyRequests");
  }),
};

const reply = (status: number, value: unknown) => new Response(pack(value), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const question = z.object({ slug: z.string().optional(), input: z.record(z.string(), z.unknown()).default({}) });

export async function answerApp(name: string, request: Request): Promise<Response> {
  const asked = question.safeParse(await request.json().catch(() => null));
  if (!asked.success) return reply(400, { error: "badRequest" });
  const { slug, input } = asked.data;

  async function run<Who, S extends z.ZodType>({ input: schema, run }: { input: S; run: (who: Who, input: z.output<S>) => Promise<unknown> }, who: Who) {
    const parsed = schema.safeParse(input);
    return parsed.success ? reply(200, await run(who, parsed.data)) : reply(422, { fieldErrors: fieldErrorsOf(parsed.error) });
  }

  try {
    if (Object.hasOwn(visitorOps, name)) return await run(visitorOps[name as keyof typeof visitorOps] as never, request);
    const seller = await visitor(request);
    if (!seller) return reply(401, { error: "signedOut" });
    if (Object.hasOwn(sellerOps, name)) return await run(sellerOps[name as keyof typeof sellerOps] as never, seller);
    if ((await pinState(seller.session, seller.pin)) !== "open") return reply(423, { error: "locked" });
    if (Object.hasOwn(accountOps, name)) return await run(accountOps[name as keyof typeof accountOps] as never, seller);
    const actor = slug && Object.hasOwn(storeOps, name) ? await getMembership(seller.session.user.id, slug) : null;
    if (!actor) return reply(404, { error: "notFound" });
    return await run(storeOps[name as keyof typeof storeOps] as never, actor);
  } catch (e) {
    if (e instanceof ServiceError) return reply(422, { error: e.code, data: e.data });
    throw e;
  }
}
