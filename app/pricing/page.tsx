import { Check } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PublicShell, Uzs } from "@/components/data";
import { Card } from "@/components/ui";
import { TopBar } from "@/components/top-bar";
import { listPlans } from "@/server/services/platform";

const KINDS = ["branches", "staff", "products"] as const;

// Public plan catalogue (PRD P-2). Billing is manual in the MVP, so there is no checkout here.
export default async function PricingPage() {
  const [t, plans] = await Promise.all([getTranslations("pricing"), listPlans()]);
  const shown = plans.filter((p) => p.isPublic);
  return (
    <PublicShell header={<TopBar />} kicker="Nasiya" title={t("title")} lead={t("lead")}>
      <ul className="grid gap-4 sm:grid-cols-3">
        {shown.map((p) => (
          <li key={p.key}>
            <Card className="flex h-full flex-col">
              <h2 className="text-lg font-medium">{p.name}</h2>
              <p className="mt-2 text-2xl font-medium">{p.priceUzs === null ? t("askPrice") : <Uzs value={p.priceUzs} />}</p>
              {p.priceUzs !== null && <p className="text-xs text-dim">{t("perMonth")}</p>}
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {KINDS.map((k) => (
                  <li key={k} className="flex items-center gap-2">
                    <Check aria-hidden className="size-4 text-up" />
                    {p.limits[k] === null ? t(`unlimited.${k}`) : t(`limit.${k}`, { count: p.limits[k] })}
                  </li>
                ))}
              </ul>
            </Card>
          </li>
        ))}
      </ul>
      <Card className="text-center text-sm">
        {t("start")}{" "}
        <Link href="/sign-up" className="font-medium text-brand-300 hover:underline">
          {t("signUp")}
        </Link>
      </Card>
    </PublicShell>
  );
}
