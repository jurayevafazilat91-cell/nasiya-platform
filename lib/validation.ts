import { z } from "zod";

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

export const storeInput = z.object({ storeName: name, slug });
export const signUpInput = storeInput.extend({ name, email, password });
export const signInInput = z.object({ email, password: z.string().min(1).max(128) });
export const resetRequestInput = z.object({ email });
export const resetPasswordInput = z.object({ token: z.string().min(1), password });

export type FormState = {
  error?: string;
  notice?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

const SECRET_FIELDS = new Set(["password", "token"]);

// Validates text form fields. On failure returns the state to show: one error per field and the
// submitted values to refill the form (secrets are never echoed back).
export function parseForm<T extends z.ZodType>(schema: T, formData: FormData) {
  const raw: Record<string, string> = {};
  for (const [key, value] of formData) if (typeof value === "string" && !key.startsWith("$")) raw[key] = value;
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
