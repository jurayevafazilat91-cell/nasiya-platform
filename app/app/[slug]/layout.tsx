import {
  ArrowLeftRight,
  Banknote,
  Bell,
  ChartNoAxesColumn,
  Download,
  FileText,
  LayoutGrid,
  Search,
  Settings,
  ShoppingCart,
  Smartphone,
  Store,
  Users,
  UsersRound,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Menu } from "@/components/menu";
import { StoreNav } from "@/components/store-nav";
import { LocalePicker, Logo, SignOut, Star } from "@/components/top-bar";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/server/auth/session";
import { unreadCount } from "@/server/services/notifications";

// Navigation only. Each page still checks access itself with requirePermission (a layout does not
// re-run on client navigation). Every page starts with a PageHero, whose title moves up into this
// bar on wide screens (`.store`).
export default async function StoreLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [member, t] = await Promise.all([requireMember(slug), getTranslations("storeNav")]);
  const base = `/app/${slug}`;
  const unread = await unreadCount(member);
  const bell = unread > 0 ? t("notificationsCount", { count: unread }) : t("notifications");
  const groups = [
    { label: t("groups.main"), links: [{ href: base, label: t("overview"), icon: <LayoutGrid aria-hidden /> }] },
    {
      label: t("groups.sales"),
      links: [
        { href: `${base}/pos`, label: t("pos"), icon: <ShoppingCart aria-hidden /> },
        { href: `${base}/sales`, label: t("sales"), icon: <ArrowLeftRight aria-hidden /> },
        { href: `${base}/products`, label: t("products"), icon: <Smartphone aria-hidden /> },
        { href: `${base}/customers`, label: t("customers"), icon: <Users aria-hidden /> },
      ],
    },
    {
      label: t("groups.money"),
      links: [
        { href: `${base}/agreements`, label: t("agreements"), icon: <FileText aria-hidden /> },
        { href: `${base}/payments`, label: t("payments"), icon: <Banknote aria-hidden /> },
        { href: `${base}/cash`, label: t("cash"), icon: <Wallet aria-hidden /> },
        { href: `${base}/reports`, label: t("reports"), icon: <ChartNoAxesColumn aria-hidden /> },
      ],
    },
    {
      label: t("groups.store"),
      links: [
        { href: `${base}/settings/staff`, label: t("staff"), icon: <UsersRound aria-hidden /> },
        { href: `${base}/settings`, label: t("settings"), icon: <Settings aria-hidden /> },
      ],
    },
  ];
  const nav = <StoreNav label={t("label")} groups={groups} />;
  const user = (
    <div className="card-inner flex items-center gap-2.5 p-2.5">
      <Avatar name={member.user.name} size="sm" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm">{member.user.name}</span>
        <span className="block text-[11px] text-dim">{t("seller")}</span>
      </span>
      <SignOut />
    </div>
  );
  return (
    <div className="store min-h-dvh bg-[radial-gradient(50%_360px_at_60%_0,#232130,transparent)] lg:grid lg:grid-cols-[212px_minmax(0,1fr)] print:block">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-7 overflow-y-auto border-r border-line bg-panel px-4 pt-6 pb-4 lg:flex print:hidden">
        <div className="flex items-center gap-3 px-1">
          <Star className="size-5 shrink-0" />
          <Link href={base} className="min-w-0 flex-1 rounded leading-tight">
            <span className="block truncate text-[15px]">{member.tenant.name}</span>
            <span className="block text-[11px] text-dim">Nasiya</span>
          </Link>
          <Link href={`${base}/settings/store`} aria-label={t("storeSettings")} title={t("storeSettings")} className="btn size-7 shrink-0 rounded-lg p-0">
            <Store aria-hidden className="size-3.5" />
          </Link>
        </div>
        {nav}
        <div className="mt-auto">{user}</div>
      </aside>
      <div className="mx-auto w-full max-w-[1400px] min-w-0 px-4 pb-12 lg:px-5">
        <header className="z-20 flex h-[68px] items-center gap-2 max-lg:sticky max-lg:top-0 max-lg:-mx-4 max-lg:bg-canvas/95 max-lg:px-4 lg:relative lg:justify-end print:hidden">
          <div className="mr-auto lg:hidden">
            <Logo />
          </div>
          <form action={`${base}/customers`} role="search" className="relative hidden w-56 lg:block">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <input name="q" type="search" aria-label={t("search")} placeholder={t("search")} className="field py-[7px] pl-9 text-[13px]" />
          </form>
          <Link href={`${base}/notifications`} aria-label={bell} title={bell} className="btn relative size-9 p-0">
            <Bell aria-hidden className="size-4" />
            {unread > 0 && <span aria-hidden className="absolute top-2 right-2 size-1.5 rounded-full bg-[#fb7742]" />}
          </Link>
          <Link href={`${base}/reports`} className="btn hidden h-9 text-[13px] lg:inline-flex">
            <Download aria-hidden className="size-3.5" />
            {t("export")}
          </Link>
          <div className="hidden lg:block">
            <LocalePicker />
          </div>
          <Menu label={t("menu")}>
            {nav}
            <LocalePicker />
            {user}
          </Menu>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}
