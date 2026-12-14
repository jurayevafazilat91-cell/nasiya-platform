import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Email noto'g'ri").max(120);

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Ismingizni kiriting").max(60),
  email,
  password: z.string().min(8, "Parol kamida 8 ta belgi").max(100),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Parolni kiriting").max(100),
});

export const phone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[^\d+]/g, ""))
  .pipe(z.string().regex(/^\+?998\d{9}$/, "Telefon: +998 XX XXX XX XX"));

export const addressSchema = z.object({
  fullName: z.string().trim().min(3, "To'liq ism kiriting").max(80),
  phone,
  city: z.string().trim().min(2, "Shaharni tanlang").max(40),
  address: z.string().trim().min(5, "Manzilni to'liq kiriting").max(200),
});

/** Only same-origin paths: blocks `//host`, `/\host` and absolute URLs (open redirect). */
/** Record ids arriving as server action arguments (those are untyped at runtime). */
export const idSchema = z.string().min(1).max(40);

export function safeNext(next: unknown, fallback = "/account"): string {
  // Browsers strip tabs/newlines from URLs, so "/\t/evil.com" would become "//evil.com": reject control chars outright.
  return typeof next === "string" && /^\/(?![/\\])/.test(next) && !/[\x00-\x1f\x7f\\]/.test(next) ? next : fallback;
}

export type FormState = { error?: string; fields?: Record<string, string[] | undefined>; values?: Record<string, string>; ok?: boolean; redirect?: string } | undefined;

export const reviewSchema = z.object({
  productId: z.string().min(1).max(40),
  rating: z.coerce.number().int().min(1, "Baho tanlang").max(5),
  comment: z.string().trim().min(5, "Kamida 5 ta belgi yozing").max(1000),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Ismingizni kiriting").max(60),
  phone: z.union([z.literal("").transform(() => null), phone]),
});
