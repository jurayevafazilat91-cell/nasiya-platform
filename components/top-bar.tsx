import { Box, LogOut } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions";
import { LocaleSwitch } from "@/components/locale-switch";
import { Avatar } from "@/components/ui";
import { LOCALES } from "@/i18n/request";
import { getSession } from "@/server/auth/session";

// Upper half of the dark panel on every page; a PageHero (or the page's own dark section)
// continues it below, rounded at the bottom.
export async function TopBar({ nav }: { nav?: ReactNode }) {
  const [t, locale, session] = await Promise.all([getTranslations("nav"), getLocale(), getSession()]);
  return (
    // The 1px shadow in the panel colour hides the sub-pixel seam where the hero joins.
    <header className="relative z-[1] rounded-t-3xl bg-ink-950 px-4 pt-4 text-white shadow-[0_1px_0_0_var(--color-ink-950)] sm:px-6 sm:pt-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-full pr-2 font-bold tracking-tight">
          <span className="grid size-9 place-items-center rounded-full bg-brand-500 shadow-lg shadow-brand-500/30">
            <Box aria-hidden className="size-[18px]" />
          </span>
          Nasiya
        </Link>
        {/* The store has a dozen sections: they get a row of their own below the brand. */}
        {nav && <div className="order-last w-full min-w-0">{nav}</div>}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <LocaleSwitch locale={locale} locales={LOCALES} label={t("language")} />
          {session ? (
            <>
              {!nav && (
                <Link href="/app" className="pressable hidden rounded-full px-3 py-2 text-sm font-semibold text-white/70 hover:bg-white/10 hover:text-white sm:block">
                  {t("dashboard")}
                </Link>
              )}
              <span className="flex items-center gap-2 pl-1" title={session.user.name}>
                <Avatar name={session.user.name} size="sm" />
                <span className="hidden max-w-36 truncate text-sm font-semibold md:block">{session.user.name}</span>
              </span>
              <form action={signOut}>
                <button
                  aria-label={t("signOut")}
                  title={t("signOut")}
                  className="pressable grid size-9 place-items-center rounded-full border border-white/15 text-white/75 hover:bg-white/10 hover:text-white"
                >
                  <LogOut aria-hidden className="size-4" />
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/sign-in" className="pressable rounded-full px-3 py-2 text-sm font-semibold text-white/75 hover:bg-white/10 hover:text-white">
                {t("signIn")}
              </Link>
              <Link href="/sign-up" className="pressable hidden rounded-full bg-brand-600 px-4 py-2 text-sm font-bold hover:bg-brand-700 sm:block">
                {t("signUp")}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
