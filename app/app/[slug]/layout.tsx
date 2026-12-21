import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { StoreNav } from "@/components/store-nav";
import { TopBar } from "@/components/top-bar";
import type { Permission } from "@/server/authz/permissions";
import { requireMember } from "@/server/auth/session";
import { AGREEMENT_READERS } from "@/server/services/agreements";
import { CUSTOMER_READERS } from "@/server/services/customers";
import { unreadCount } from "@/server/services/notifications";
import { PAYMENT_READERS } from "@/server/services/payments";
import { SALE_READERS } from "@/server/services/sales";

// Navigation only: it shows the sections the member's permissions allow. Each page still checks
// access itself with requirePermission (a layout does not re-run on client navigation). Every
// page starts with a PageHero, which continues the dark panel this TopBar opens.
export default async function StoreLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [member, t] = await Promise.all([requireMember(slug), getTranslations("storeNav")]);
  const base = `/app/${slug}`;
  const any = (...permissions: Permission[]) => permissions.some((p) => member.permissions.has(p));
  const unread = await unreadCount(member);
  const links = [
    { href: base, label: t("overview") },
    any("sale.create") && { href: `${base}/pos`, label: t("pos") },
    any(...SALE_READERS) && { href: `${base}/sales`, label: t("sales") },
    any(...AGREEMENT_READERS) && { href: `${base}/agreements`, label: t("agreements") },
    any(...PAYMENT_READERS) && { href: `${base}/payments`, label: t("payments") },
    any(...CUSTOMER_READERS) && { href: `${base}/customers`, label: t("customers") },
    any("product.manage", "inventory.receive", "inventory.adjust", "inventory.transfer", "sale.create") && { href: `${base}/products`, label: t("products") },
    any("inventory.receive", "inventory.adjust", "inventory.transfer") && { href: `${base}/inventory`, label: t("inventory") },
    any("cash_session.open", "cash_session.close", "report.view") && { href: `${base}/cash`, label: t("cash") },
    any("report.view", "report.full") && { href: `${base}/reports`, label: t("reports") },
    { href: `${base}/notifications`, label: unread > 0 ? t("notificationsCount", { count: unread }) : t("notifications") },
    any("staff.manage") && { href: `${base}/settings/staff`, label: t("staff") },
    any("store.settings", "billing.manage", "audit.view") && { href: `${base}/settings`, label: t("settings") },
  ].filter((l) => l !== false);
  return (
    <>
      <TopBar nav={<StoreNav label={t("label")} links={links} />} />
      <main>{children}</main>
    </>
  );
}
