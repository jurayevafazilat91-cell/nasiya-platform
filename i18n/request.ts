import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

export const LOCALES = ["uz", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);

// No locale in the URL: the choice lives in a cookie, Uzbek by default.
export default getRequestConfig(async () => {
  const saved = (await cookies()).get("locale")?.value;
  const locale: Locale = isLocale(saved) ? saved : "uz";
  return { locale, messages: (await import(`../messages/${locale}.json`)).default };
});
