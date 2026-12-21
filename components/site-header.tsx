import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { setLocale, signOut } from "@/app/actions";
import { LOCALES } from "@/i18n/request";
import { getSession } from "@/server/auth/session";

export async function SiteHeader() {
  const [t, locale, session] = await Promise.all([getTranslations("nav"), getLocale(), getSession()]);
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="font-semibold tracking-tight text-brand-800">
          Nasiya Platform
        </Link>
        <nav className="flex items-center gap-3 text-sm">
          <form action={setLocale} aria-label={t("language")} className="flex gap-1">
            {LOCALES.map((l) => (
              <button
                key={l}
                name="locale"
                value={l}
                aria-pressed={l === locale}
                className="rounded px-2 py-1 uppercase text-stone-500 aria-pressed:bg-stone-100 aria-pressed:font-semibold aria-pressed:text-stone-900"
              >
                {l}
              </button>
            ))}
          </form>
          {session ? (
            <>
              <Link href="/app" className="text-stone-700 hover:text-stone-900">
                {t("dashboard")}
              </Link>
              <form action={signOut}>
                <button className="text-stone-700 hover:text-stone-900">{t("signOut")}</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/sign-in" className="text-stone-700 hover:text-stone-900">
                {t("signIn")}
              </Link>
              <Link href="/sign-up" className="rounded-md bg-brand-700 px-3 py-1.5 font-medium text-white hover:bg-brand-800">
                {t("signUp")}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
