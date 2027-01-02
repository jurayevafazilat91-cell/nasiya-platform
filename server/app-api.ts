import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { confirmInput, customerInput, fieldErrorsOf, isoDate, newPinInput, openPinInput, paymentInput, quoteInput, reasonInput, returnInput, saleInput, signInInput } from "@/lib/validation";
import { pack } from "@/lib/wire";
import { auth } from "@/server/auth/auth";
import { createPin, lockSession, openWithPin, pinState, sendPinReset } from "@/server/auth/pin";
import { confirmAgreement, getAgreement, setDisputed } from "@/server/services/agreements";
import { searchForSale } from "@/server/services/catalog";
import { ServiceError } from "@/server/services/context";
import { createCustomer, type CustomerInput, getCustomer, listCustomers, updateCustomer } from "@/server/services/customers";
import { getPayment, listPayments, recordPayment, reversePayment } from "@/server/services/payments";
import { remind } from "@/server/services/reminders";
import { dashboard, dueCalendar } from "@/server/services/reports";
import { cancelInstallmentSale, completeSale, getSale, listSales, quoteInstallment, returnSaleLines } from "@/server/services/sales";
import { getStoreSettings } from "@/server/services/settings";
import { getMembership, listMyTenants, type Membership } from "@/server/services/tenancy";

// What the mobile app can ask for (DECISIONS D-057), each one a service that the pages use too. An app on somebody's
// phone is not updated with the site: add fields and operations, do not rename or remove them.

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;
type Visitor = { session: Session; cookie: string; pin: string | undefined };

const op =
  <Who>() =>
  <S extends z.ZodType, O>(input: S, run: (who: Who, input: z.output<S>) => Promise<O>) => ({ input, run });
const inStore = op<Membership>();
const signedIn = op<Visitor>();
const none = z.object({});
const one = z.object({ id: z.uuid() });

const toCustomer = ({ consentTelegram, consentSms, fullName, phone, phone2, address, notes }: z.output<typeof customerInput>): CustomerInput => ({ fullName, phone, phone2, address, notes, consent: { telegram: consentTelegram, sms: consentSms } });

// Behind the seller's code and the membership, like every page of the cabinet.
export const storeOps = {
  today: inStore(none, async (actor) => {
    const [figures, calendar, { card }] = await Promise.all([dashboard(actor), dueCalendar(actor), getStoreSettings(actor)]);
    return { ...figures, due: calendar.agreements, card };
  }),
  remind: inStore(one, (actor, { id }) => remind(actor, id)),

  customers: inStore(z.object({ q: z.string().max(100).optional() }), listCustomers),
  customer: inStore(one, async (actor, { id }) => {
    const { telegramChatId, ...customer } = await getCustomer(actor, id);
    return { ...customer, telegram: telegramChatId !== null };
  }),
  createCustomer: inStore(customerInput, async (actor, input) => {
    const result = await createCustomer(actor, toCustomer(input), input.confirmDuplicate);
    if ("duplicates" in result) throw new ServiceError("duplicatePhone", result.duplicates);
    return result;
  }),
  updateCustomer: inStore(customerInput.extend(one.shape), (actor, input) => updateCustomer(actor, input.id, toCustomer(input))),

  agreement: inStore(one, async (actor, { id }) => {
    const [agreement, { card }] = await Promise.all([getAgreement(actor, id), getStoreSettings(actor)]);
    return { ...agreement, card }; // the card goes into a reminder by SMS
  }),
  confirmAgreement: inStore(confirmInput.extend(one.shape), (actor, input) => confirmAgreement(actor, input.id, input.warningsExplained)),
  setDisputed: inStore(one.extend({ disputed: z.boolean() }), (actor, input) => setDisputed(actor, input.id, input.disputed)),

  payments: inStore(z.object({ from: isoDate, to: isoDate }), listPayments),
  payment: inStore(one, (actor, { id }) => getPayment(actor, id)),
  recordPayment: inStore(paymentInput.extend({ agreementId: z.uuid() }), recordPayment),
  reversePayment: inStore(reasonInput.extend(one.shape), (actor, input) => reversePayment(actor, input.id, input.reason)),

  goods: inStore(z.object({ q: z.string().max(100) }), (actor, { q }) => searchForSale(actor, q)),
  quote: inStore(quoteInput, quoteInstallment),
  // A device that was sold before is refused with the earlier sales, and sold once they come back in `resold`.
  sell: inStore(saleInput, (actor, { terms, ...sale }) => completeSale(actor, { ...sale, terms: terms ?? undefined })),
  sales: inStore(z.object({ from: isoDate, to: isoDate }), listSales),
  sale: inStore(one, (actor, { id }) => getSale(actor, id)),
  returnSale: inStore(returnInput.extend(one.shape), (actor, input) => returnSaleLines(actor, input.id, input.itemIds, input.reason)),
  cancelSale: inStore(reasonInput.extend(one.shape), (actor, input) => cancelInstallmentSale(actor, input.id, input.reason)),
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

// A phone has no browser to keep the session's cookie, so the app keeps its value and sends it in a header. A request
// with the cookie alone is refused: another site could make the browser send one.
const cookieName = async () => (await auth.$context).authCookies.sessionToken.name;

async function visitor(request: Request): Promise<Visitor | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer ([\w.%~+/=-]+)$/)?.[1];
  if (!token) return null;
  const cookie = `${await cookieName()}=${token}`;
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  return session && { session, cookie, pin: request.headers.get("x-nasiya-pin") ?? undefined };
}

// Through the handler and not auth.api: only requests to it are counted against guessing (server/auth/auth.ts).
async function signIn(request: Request, input: z.output<typeof signInInput>) {
  const headers = new Headers({ "content-type": "application/json" });
  for (const name of ["cf-connecting-ip", "x-forwarded-for", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const ask = (path: string, body: object) => auth.handler(new Request(`${env.BETTER_AUTH_URL}/api/auth/${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  const r = await ask("sign-in/email", { ...input, rememberMe: true });
  const start = `${await cookieName()}=`;
  const cookie = r.headers.getSetCookie().find((c) => c.startsWith(start));
  if (r.ok && cookie) return { token: cookie.slice(start.length).split(";")[0] };
  const { code } = (await r.json().catch(() => ({}))) as { code?: string };
  if (code === "EMAIL_NOT_VERIFIED") {
    const again = await ask("send-verification-email", { email: input.email, callbackURL: "/app" });
    throw new ServiceError(again.ok ? "emailNotVerified" : "tooManyRequests");
  }
  throw new ServiceError(r.status === 429 ? "tooManyRequests" : r.status === 401 ? "invalidCredentials" : "badRequest");
}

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
    if (name === "signIn") return await run({ input: signInInput, run: signIn }, request);
    const seller = await visitor(request);
    if (!seller) return reply(401, { error: "signedOut" });
    if (Object.hasOwn(sellerOps, name)) return await run(sellerOps[name as keyof typeof sellerOps] as never, seller);
    if ((await pinState(seller.session, seller.pin)) !== "open") return reply(423, { error: "locked" });
    const actor = slug && Object.hasOwn(storeOps, name) ? await getMembership(seller.session.user.id, slug) : null;
    if (!actor) return reply(404, { error: "notFound" });
    return await run(storeOps[name as keyof typeof storeOps] as never, actor);
  } catch (e) {
    if (e instanceof ServiceError) return reply(422, { error: e.code, data: e.data });
    throw e;
  }
}
