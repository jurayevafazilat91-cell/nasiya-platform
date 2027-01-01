import { ArrowUpRight, LogOut } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { useId } from "react";
import { signOut } from "@/app/actions";
import { LocaleSwitch } from "@/components/locale-switch";
import { Menu } from "@/components/menu";
import { STAR } from "@/components/stars";
import { LOCALES } from "@/i18n/request";
import { getSession } from "@/server/auth/session";

// The four-pointed star of the logo.
export function Star({ className = "" }: { className?: string }) {
  const id = useId(); // a gradient in a hidden copy (the desktop sidebar) would not paint this one
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#8a63e8" />
          <stop offset="1" stopColor="#3f278c" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d={STAR} />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5 justify-self-start rounded font-display text-[22px] font-medium">
      <Star className="size-6" />
      Nasiya
    </Link>
  );
}

export async function LocalePicker() {
  const [t, locale] = await Promise.all([getTranslations("nav"), getLocale()]);
  return <LocaleSwitch locale={locale} locales={LOCALES} label={t("language")} />;
}

export async function SignOut() {
  const t = await getTranslations("nav");
  return (
    <form action={signOut}>
      <button aria-label={t("signOut")} title={t("signOut")} className="btn size-9 p-0">
        <LogOut aria-hidden className="size-4" />
      </button>
    </form>
  );
}

// Top bar of every page outside a store: logo, the lit centre navigation, sign-in and sign-up.
// The navigation is the landing page's sections, which a signed-in visitor cannot open: they get the store.
export async function TopBar() {
  const [t, session] = await Promise.all([getTranslations("nav"), getSession()]);
  const links = [
    { href: "/#features", label: t("features") },
    { href: "/#benefits", label: t("benefits") },
    { href: "/#how", label: t("how") },
  ];
  const account = session ? (
    <>
      <Link href="/app" className="btn-violet px-4.5 py-2.5 text-base">
        {t("dashboard")}
        <ArrowUpRight aria-hidden className="size-4" />
      </Link>
      <SignOut />
    </>
  ) : (
    <>
      <Link href="/sign-in" className="rounded px-1 text-lg font-light text-soft transition-colors hover:text-white">
        {t("signIn")}
      </Link>
      <Link href="/sign-up" className="btn-violet px-4.5 py-2.5 text-base">
        {t("signUp")}
        <ArrowUpRight aria-hidden className="size-4" />
      </Link>
    </>
  );
  return (
    // Three columns on wide screens: the navigation is centred while there is room and never
    // runs under the buttons.
    <header className="relative z-20 mx-auto flex h-[68px] max-w-[1200px] items-center justify-between gap-4 px-4 lg:mt-[19px] lg:grid lg:grid-cols-[1fr_auto_1fr] xl:px-0">
      <Logo />
      {!session && (
        <nav aria-label={t("sections")} className="lit-pill hidden whitespace-nowrap lg:block">
          <ul className="flex items-center gap-4 px-4 py-[9px] text-sm font-light xl:gap-8 xl:px-6 xl:text-lg">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="rounded text-soft transition-colors hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="hidden items-center gap-4 justify-self-end whitespace-nowrap lg:col-start-3 lg:flex">
        <LocalePicker />
        {account}
      </div>
      <Menu label={t("menu")}>
        {!session && (
          <ul className="space-y-1 text-xl font-light">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="block py-2.5">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-4">{account}</div>
        <div>
          <LocalePicker />
        </div>
      </Menu>
    </header>
  );
}
