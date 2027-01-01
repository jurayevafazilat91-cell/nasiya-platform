import { randomUUID } from "node:crypto";
import { ChartNoAxesColumn, LayoutGrid, Search, Settings, ShoppingCart, Smartphone, Users } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LockButton } from "@/components/idle-lock";
import { Menu } from "@/components/menu";
import { StoreNav } from "@/components/store-nav";
import { LocalePicker, SignOut, Star } from "@/components/top-bar";
import { requireMember } from "@/server/auth/session";
import { Assistant } from "./assistant/assistant";

// Navigation only. Each page still checks access itself with requireMember (a layout does not
// re-run on client navigation). Every page starts with a PageHero, whose title moves up into this
// bar on wide screens (`.store`).
export default async function StoreLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [member, t] = await Promise.all([requireMember(slug), getTranslations("storeNav")]);
  const base = `/app/${slug}`;
  const nav = (
    <StoreNav
      label={t("label")}
      links={[
        { href: base, label: t("home"), icon: <LayoutGrid aria-hidden /> },
        { href: `${base}/pos`, label: t("pos"), icon: <ShoppingCart aria-hidden /> },
        { href: `${base}/customers`, label: t("customers"), icon: <Users aria-hidden /> },
        { href: `${base}/products`, label: t("products"), icon: <Smartphone aria-hidden /> },
        { href: `${base}/reports`, label: t("reports"), icon: <ChartNoAxesColumn aria-hidden /> },
        { href: `${base}/settings`, label: t("settings"), icon: <Settings aria-hidden /> },
      ]}
    />
  );
  // Called twice: one element shown in two places would share the star's gradient id, and the copy
  // in the hidden sidebar would leave the phone's star unpainted.
  const brand = () => (
    <Link href={base} className="flex min-w-0 items-center gap-3 rounded leading-tight">
      <Star className="size-5 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate text-[15px]">{member.tenant.name}</span>
        <span className="block text-[11px] text-dim">Nasiya</span>
      </span>
    </Link>
  );
  const user = (
    <div className="card-inner flex items-center gap-2.5 p-2.5">
      <span className="min-w-0 flex-1 truncate pl-1 text-sm">{member.user.name}</span>
      <LockButton label={t("lock")} />
      <SignOut />
    </div>
  );
  return (
    <div className="store min-h-dvh overflow-x-clip bg-[radial-gradient(50%_360px_at_60%_0,#232130,transparent)] lg:grid print:block">
      <aside className="sticky top-0 hidden h-dvh w-53 flex-col gap-7 justify-self-end overflow-y-auto border-r border-line bg-panel px-4 pt-6 pb-4 lg:flex tight:invisible print:hidden">
        {brand()}
        {nav}
        {user}
      </aside>
      <div className="mx-auto w-full max-w-[1400px] min-w-0 px-4 pb-24 lg:px-5">
        {/* The open menu lies over the assistant's button. */}
        <header className="z-20 has-aria-expanded:z-30 flex h-[68px] items-center gap-2 max-lg:sticky max-lg:top-0 max-lg:-mx-4 max-lg:bg-canvas/95 max-lg:px-4 lg:relative lg:justify-end print:hidden">
          <div className="mr-auto min-w-0 lg:hidden">{brand()}</div>
          <form action={`${base}/customers`} role="search" className="relative hidden w-56 lg:block [.store:has(#customer-search)_&]:hidden!">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <input name="q" type="search" aria-label={t("search")} placeholder={t("search")} className="field py-[7px] pl-9 text-[13px]" />
          </form>
          <div className="hidden lg:block tight:hidden">
            <LocalePicker />
          </div>
          <Menu label={t("menu")}>
            {nav}
            <LocalePicker />
            {user}
          </Menu>
        </header>
        {/* Pages lay out by its width (`mid:`, `wide:`), not the window's: the assistant makes it narrower. */}
        <main className="@container/page print:[container-type:normal]">{children}</main>
      </div>
      <Assistant slug={slug} stamp={randomUUID()} />
    </div>
  );
}
