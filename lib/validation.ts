import { z } from "zod";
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
