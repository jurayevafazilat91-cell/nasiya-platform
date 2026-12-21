import { Building2, CreditCard, KeyRound, ScrollText, Store, Users } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/page-hero";
import type { Permission } from "@/server/authz/permissions";
import { requireAny } from "@/server/auth/session";

// Settings sections the member may open.
export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireAny(slug, "store.settings", "billing.manage", "audit.view", "staff.manage");
  const t = await getTranslations("settingsIndex");
  const base = `/app/${slug}/settings`;
  const sections: { key: string; perms: Permission[]; icon: typeof Store }[] = [
    { key: "store", perms: ["store.settings"], icon: Store },
    { key: "staff", perms: ["staff.manage"], icon: Users },
    { key: "roles", perms: ["store.settings"], icon: KeyRound },
    { key: "branches", perms: ["store.settings"], icon: Building2 },
    { key: "plan", perms: ["store.settings", "billing.manage"], icon: CreditCard },
    { key: "audit", perms: ["audit.view"], icon: ScrollText },
  ];
  const shown = sections.filter((s) => s.perms.some((p) => member.permissions.has(p)));

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} />
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map(({ key, icon: Icon }) => (
          <li key={key}>
            <Link href={`${base}/${key}`} className="group pressable flex h-full items-start gap-4 rounded-2xl bg-white p-5 shadow-card transition-shadow hover:shadow-lift">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <Icon aria-hidden className="size-5" />
              </span>
              <span>
                <span className="block font-bold">{t(`${key}.title`)}</span>
                <span className="mt-0.5 block text-sm text-slate-500">{t(`${key}.lead`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
