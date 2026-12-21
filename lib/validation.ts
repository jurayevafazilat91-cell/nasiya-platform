import { z } from "zod";
import { addMonthsClamped, isIsoDate } from "@/lib/dates";
import { ROUNDING_UNITS } from "@/lib/installments";
import { parseUzs } from "@/lib/money";
import { PERMISSIONS } from "@/server/authz/permissions";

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

// A checkbox group: absent = none ticked, one value = a string, several = an array.
const list = <T extends z.ZodType>(item: T, min = 0) =>
  z.preprocess((v) => (v === undefined ? [] : [v].flat()), z.array(item).min(min).max(100));
const id = z.uuid();

// Uzbek mobile number as 12 digits (998XXXXXXXXX); 9 digits get the country code.
export const phone = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .transform((d) => (d.length === 9 ? `998${d}` : d))
  .pipe(z.string().regex(/^998\d{9}$/));

// Staff login (DECISIONS D-018): one account per store, username "{slug}.{phone}".
export const staffUsername = (storeSlug: string, phoneDigits: string) => `${storeSlug}.${phoneDigits}`;
export const isStaffUsername = (value: string) => /^[a-z0-9-]{3,40}\.998\d{9}$/.test(value);
export const phoneOfUsername = (value: string) => value.slice(value.lastIndexOf(".") + 1);
export const formatPhone = (d: string) => `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;

export const storeInput = z.object({ storeName: name, slug });
export const signUpInput = storeInput.extend({ name, email, password });
export const signInInput = z.object({ email, password: z.string().min(1).max(128) });
export const staffSignInInput = z.object({ store: slug, phone, password: z.string().min(1).max(128) });
export const resetRequestInput = z.object({ email });
export const resetPasswordInput = z.object({ token: z.string().min(1), password });
export const changePasswordInput = z.object({ currentPassword: z.string().min(1).max(128), password });

export const branchInput = z.object({ branchName: name });
export const roleInput = z.object({ roleName: name, permissions: list(z.enum(PERMISSIONS), 1) });
export const staffAccessInput = z.object({ roleIds: list(id, 1), branchIds: list(id) });
export const staffInput = staffAccessInput.extend({ name, phone, password });
export const staffPasswordInput = z.object({ password });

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
const optionalId = z.string().transform((v) => v || null).pipe(z.uuid().nullable());
const checkbox = z.preprocess((v) => v === "on" || v === "true", z.boolean());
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
export const receiveInput = z.object({ branchId: z.uuid(), variantId: z.uuid(), qty: optionalInt(1, 10_000), unitCost: z.string().transform((v) => v.trim()).pipe(z.union([z.literal("").transform(() => null), uzs])), codes: z.string().max(20_000), note: optionalText(200) });
export const adjustInput = z.object({ branchId: z.uuid(), variantId: z.uuid(), delta: z.coerce.number().int().refine((n) => n !== 0 && Math.abs(n) <= 10_000), reason });
export const lowStockInput = z.object({ branchId: z.uuid(), lowStock: int(0, 100_000) });
export const transferInput = z.object({ fromBranchId: z.uuid(), toBranchId: z.uuid(), variantId: optionalId, qty: optionalInt(1, 10_000), codes: z.string().max(20_000), note: optionalText(200) });
export const writeOffInput = z.object({ reason });

// One unit per line: "IMEI1", "IMEI1 IMEI2" or a serial number.
export function parseUnitCodes(codes: string) {
  return codes
    .split(/\r?\n/)
    .map((line) => line.trim().split(/[\s,;]+/).filter(Boolean))
    .filter((parts) => parts.length > 0)
    .map(([first, second]) => (/^\d{15}$/.test(first) ? { imei1: first, imei2: second && /^\d{15}$/.test(second) ? second : null, serial: null } : { imei1: null, imei2: null, serial: first }));
}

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
export const refundInput = z.object({ amount: positiveUzs, method: z.enum(["cash", "card", "transfer"]), branchId: z.uuid(), reason, idempotencyKey: key });
export const confirmInput = z.object({ warningsExplained: checkbox });
export const returnInput = z.object({ itemIds: list(z.uuid(), 1), reason });
export const reconcileInput = z.object({ paymentIds: list(z.uuid(), 1), statementRef: optionalText(60) });
export const cashOpenInput = z.object({ branchId: z.uuid(), openingFloat: uzs });
export const cashCloseInput = z.object({ counted: uzs, note: optionalText(200) });
export const storeSettingsInput = z.object({
  storeName: name,
  storePhone: text(40),
  storeAddress: text(200),
  telegram: text(100),
  roundingUnit: z.coerce.number().refine((v) => (ROUNDING_UNITS as readonly number[]).includes(v)),
  discountLimitPercent: int(0, 100),
  pq294Mode: z.enum(["warn", "block"]),
  storefront: checkbox,
  reminders: checkbox,
});
export const portalCheckInput = z.object({ last4: z.string().regex(/^\d{4}$/) });
export const subscriptionInput = z.object({ planKey: text(40, 1), status: z.enum(["trial", "active", "past_due", "cancelled"]), periodEnd: z.string().transform((v) => v || null).pipe(isoDate.nullable()) });
export const planInput = z.object({ planName: name, maxBranches: optionalInt(1, 100_000), maxStaff: optionalInt(1, 100_000), maxProducts: optionalInt(1, 10_000_000), priceUzs: z.string().transform((v) => v.trim()).pipe(z.union([z.literal("").transform(() => null), uzs])), isPublic: checkbox });
export const bhmInput = z.object({ bhm: positiveUzs, effectiveFrom: isoDate });

// The POS sends its cart as JSON (one hidden field); sums are strings because JSON has no bigint.
const jsonUzs = z.string().regex(/^\d{1,15}$/).transform(BigInt);
export const saleInput = z.object({
  branchId: z.uuid(),
  customerId: z.uuid().nullable(),
  type: z.enum(["cash", "installment"]),
  method: z.enum(["cash", "card", "transfer"]),
  idempotencyKey: key,
  lines: z.array(z.object({ variantId: z.uuid(), unitId: z.uuid().nullable(), qty: z.number().int().min(1).max(1000), discount: jsonUzs })).min(1).max(50),
  terms: z.object({ markup: jsonUzs, downPayment: jsonUzs, count: z.number().int().min(1).max(60), firstDue: isoDate, downMethod: z.enum(["cash", "card", "transfer"]) }).nullable(),
});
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

const SECRET_FIELDS = new Set(["password", "currentPassword", "token"]);

// Validates text form fields. On failure returns the state to show: one error per field and the
// submitted values to refill the form (secrets are never echoed back).
export function parseForm<T extends z.ZodType>(schema: T, formData: FormData) {
  const raw: Record<string, string | string[]> = {};
  for (const [key, value] of formData) {
    if (typeof value !== "string" || key.startsWith("$")) continue;
    const seen = raw[key];
    raw[key] = seen === undefined ? value : [seen, value].flat();
  }
  const values = Object.fromEntries(Object.entries(raw).filter(([key]) => !SECRET_FIELDS.has(key)));
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true as const, data: parsed.data as z.output<T>, values };
  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0]);
    fieldErrors[field] ??= field;
  }
  return { ok: false as const, state: { fieldErrors, values } satisfies FormState };
}
