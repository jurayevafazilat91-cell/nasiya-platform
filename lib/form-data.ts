const SECRET_FIELDS = new Set(["password", "currentPassword", "token", "botToken", "currentPin", "pin", "pinAgain"]);

// The text fields of a submitted form: `raw` to validate, `values` to refill the form, where secrets are
// never echoed back. Apart from lib/validation so that every form does not load zod.
export function readForm(formData: FormData) {
  const raw: Record<string, string | string[]> = {};
  for (const [key, value] of formData) {
    if (typeof value !== "string" || key.startsWith("$")) continue;
    const seen = raw[key];
    raw[key] = seen === undefined ? value : [seen, value].flat();
  }
  return { raw, values: Object.fromEntries(Object.entries(raw).filter(([key]) => !SECRET_FIELDS.has(key))) };
}
