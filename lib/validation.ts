import { z } from "zod";
import { addMonthsClamped, isIsoDate } from "@/lib/dates";
import { readForm } from "@/lib/form-data";
import { luhnSum } from "@/lib/imei";
import { ROUNDING_UNITS } from "@/lib/installments";
import { parseUzs } from "@/lib/money";

// Form inputs. Each field has one error message, keyed by the field name (messages/*.json "errors").
// The slug rule matches the tenant_slugs_slug_check constraint.
export const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{3,40}$/);
const name = z.string().trim().min(2).max(100);
const email = z.string().trim().toLowerCase().pipe(z.email());
const password = z.string().min(10).max(128);

const checkbox = z.preprocess((v) => v === "on" || v === "true", z.boolean());

// A checkbox group: absent = none ticked, one value = a string, several = an array.
const list = <T extends z.ZodType>(item: T, min = 0) =>
  z.preprocess((v) => (v === undefined ? [] : [v].flat()), z.array(item).min(min).max(100));

// Uzbek mobile number as 12 digits (998XXXXXXXXX); 9 digits get the country code.
export const phone = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .transform((d) => (d.length === 9 ? `998${d}` : d))
  .pipe(z.string().regex(/^998\d{9}$/));

export const formatPhone = (d: string) => `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;

export const storeInput = z.object({ storeName: name, slug });
export const signUpInput = storeInput.extend({ name, email, password });
export const signInInput = z.object({ email, password: z.string().min(1).max(128), rememberMe: checkbox });
export const resetRequestInput = z.object({ email });
export const resetPasswordInput = z.object({ token: z.string().min(1), password });
export const changePasswordInput = z.object({ currentPassword: z.string().min(1).max(128), password });

// The code of the cabinet (D-052, D-053): any characters. Keyboards write the apostrophe of oʻ differently and add a
// space after a word, which must not make another code of it.
const pinText = z.string().transform((v) => v.replace(/[ʻʼ‘’`´]/g, "'").normalize("NFKC").trim());
const currentPin = pinText.pipe(z.string().min(6).max(64));
// The first guesses of a stranger are refused: 111111, 123123, 112233, 123456, 654321, qwerty, parol123.
const RUNS = ["01234567890", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkl", "йцукенгшщзхъ", "abc123", "1q2w3e4r5t6y"].flatMap((run) => [run, [...run].reverse().join("")]);
const WORDS = /^\P{L}*(parol|password|qwerty|nasiya|kabinet|admin|пароль|насия|кабинет|админ)\P{L}*$/u;
function easyPin(code: string) {
  const c = code.toLowerCase();
  return /^(.+)\1+$/.test(c) || /^((.)\2)+$/.test(c) || WORDS.test(c) || RUNS.some((run) => run.includes(c));
}
const newPin = { pin: currentPin.refine((c) => !easyPin(c)), pinAgain: pinText };
const samePin = (v: { pin: string; pinAgain: string }) => v.pin === v.pinAgain;
export const openPinInput = z.object({ currentPin });
export const newPinInput = z.object(newPin).refine(samePin, { path: ["pinAgain"] });
export const changePinInput = z.object({ currentPin, ...newPin }).refine(samePin, { path: ["pinAgain"] });

// Where to go once the cabinet is open: a page of the cabinet, never another address.
export const cabinetPath = (v: unknown) => (typeof v === "string" && /^\/app(\/[\w-]+)*(\?[\w=&%.+-]*)?$/.test(v) ? v : "/app");

// Operations (phases 3–11). Sums are whole UZS typed with or without spaces.
const uzs = z.string().transform((v, ctx) => {
  const n = parseUzs(v);
  if (n === null) {
    ctx.addIssue({ code: "custom", message: "uzs" });
    return z.NEVER;
  }
  return n;
});
const positiveUzs = uzs.refine((n) => n > 0n);
const text = (max: number, min = 0) => z.string().trim().min(min).max(max);
const optionalText = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const optionalInt = (min: number, max: number) => z.string().trim().transform((v) => (v === "" ? null : Number(v))).pipe(z.number().int().min(min).max(max).nullable());
export const isoDate = z.string().refine(isIsoDate);
const reason = text(300, 3);
const key = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

const variantFields = { variantName: text(60), sku: text(40, 1), barcode: optionalText(40), price: uzs, cost: uzs };
export const productInput = z.object({
  productName: name,
  brand: optionalText(60),
  category: optionalText(60),
  isSerialized: checkbox,
  warrantyMonths: optionalInt(0, 120),
  ...variantFields,
});
export const productEditInput = productInput.pick({ productName: true, brand: true, category: true, isSerialized: true, warrantyMonths: true }).extend({ isActive: checkbox });
export const variantInput = z.object({ ...variantFields, isActive: checkbox });
export const customerInput = z.object({
  fullName: name,
  phone,
  phone2: z.string().transform((v) => v.trim()).pipe(z.union([z.literal("").transform(() => null), phone])),
  address: optionalText(200),
  notes: optionalText(500),
  consentTelegram: checkbox,
  consentSms: checkbox,
  confirmDuplicate: checkbox,
});
export const mergeInput = z.object({ intoId: z.uuid() });
export const paymentInput = z.object({ amount: positiveUzs, method: z.enum(["cash", "card", "transfer", "credit"]), reference: optionalText(60), note: optionalText(200), idempotencyKey: key });
export const reasonInput = z.object({ reason });
export const refundInput = z.object({ amount: positiveUzs, method: z.enum(["cash", "card", "transfer"]), reason, idempotencyKey: key });
export const confirmInput = z.object({ warningsExplained: checkbox });
export const returnInput = z.object({ itemIds: list(z.uuid(), 1), reason });
export const reconcileInput = z.object({ paymentIds: list(z.uuid(), 1), statementRef: optionalText(60) });
// The store's own card, "" = none. A wrong digit would send a customer's money to a stranger, so its check digit counts.
const card = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => v === "" || (/^\d{16}$/.test(v) && luhnSum(v) % 10 === 0));
export const storeSettingsInput = z.object({
  storeName: name,
  storePhone: text(40),
  storeAddress: text(200),
  telegram: text(100),
  roundingUnit: z.coerce.number().refine((v) => (ROUNDING_UNITS as readonly number[]).includes(v)),
  discountLimitPercent: int(0, 100),
  pq294Mode: z.enum(["warn", "block"]),
  reminders: checkbox,
  card,
});
export const botInput = z.object({ botToken: z.string().trim().regex(/^\d{5,20}:[\w-]{30,100}$/) });
export const portalCheckInput = z.object({ last4: z.string().regex(/^\d{4}$/) });

// The POS sends its cart as JSON (one hidden field); sums are strings because JSON has no bigint.
const jsonUzs = z.string().regex(/^\d{1,15}$/).transform(BigInt);
export const saleInput = z.object({
  customerId: z.uuid().nullable(),
  type: z.enum(["cash", "installment"]),
  method: z.enum(["cash", "card", "transfer"]),
  idempotencyKey: key,
  lines: z.array(z.object({ variantId: z.uuid(), serial: z.string().max(100).nullable(), qty: z.number().int().min(1).max(1000), discount: jsonUzs })).min(1).max(50),
  terms: z.object({ markup: jsonUzs, downPayment: jsonUzs, count: z.number().int().min(1).max(60), firstDue: isoDate, downMethod: z.enum(["cash", "card", "transfer"]) }).nullable(),
  resold: z.array(z.string().max(100)).max(50).default([]),
});
// Goods of a supplier's document, as the seller leaves them in the assistant's window.
export const goodsInput = z
  .array(z.object({ product: name, variant: text(60), brand: optionalText(60).nullable(), category: optionalText(60).nullable(), serial: z.boolean(), price: jsonUzs.refine((n) => n > 0n), cost: jsonUzs }))
  .min(1)
  .max(100);
export const quoteInput = z.object({ cashPrice: jsonUzs, markup: jsonUzs, downPayment: jsonUzs, count: z.number().int().min(1).max(60), firstDue: isoDate });

// ?from=…&to=… of report and list pages: valid dates in order, at most a year apart, else today.
export function dateRange(params: { from?: string | string[]; to?: string | string[] }, today: string, defaultFrom = today) {
  const from = typeof params.from === "string" && isIsoDate(params.from) ? params.from : defaultFrom;
  const to = typeof params.to === "string" && isIsoDate(params.to) && params.to >= from ? params.to : today < from ? from : today;
  const floor = addMonthsClamped(to, -12);
  return { from: from < floor ? floor : from, to };
}

export type FormState = {
  error?: string;
  notice?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string | string[]>;
};

// Validates text form fields. On failure returns the state to show: one error per field and the
// submitted values to refill the form (secrets are never echoed back).
export function parseForm<T extends z.ZodType>(schema: T, formData: FormData) {
  const { raw, values } = readForm(formData);
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true as const, data: parsed.data as z.output<T>, values };
  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0]);
    fieldErrors[field] ??= field;
  }
  return { ok: false as const, state: { fieldErrors, values } satisfies FormState };
}
