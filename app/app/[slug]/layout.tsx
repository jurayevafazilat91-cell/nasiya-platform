import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { StoreNav } from "@/components/store-nav";
import { TopBar } from "@/components/top-bar";
import { requireMember } from "@/server/auth/session";

// Navigation only: it shows the sections the member's permissions allow. Each page still checks
// access itself with requirePermission (a layout does not re-run on client navigation). Every
// page starts with a PageHero, which continues the dark panel this TopBar opens.
export default async function StoreLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [member, t] = await Promise.all([requireMember(slug), getTranslations("storeNav")]);
  const base = `/app/${slug}`;
  const links = [
    { href: base, label: t("overview") },
    member.permissions.has("staff.manage") && { href: `${base}/settings/staff`, label: t("staff") },
    member.permissions.has("store.settings") && { href: `${base}/settings/roles`, label: t("roles") },
    member.permissions.has("store.settings") && { href: `${base}/settings/branches`, label: t("branches") },
  ].filter((l) => l !== false);
  return (
    <>
      <TopBar nav={<StoreNav label={t("label")} links={links} />} />
      <main>{children}</main>
    </>
  );
}
