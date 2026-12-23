import { ArrowUpRight, Check } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PublicShell, Uzs } from "@/components/data";
import { SiteFooter } from "@/components/site-footer";
import { TopBar } from "@/components/top-bar";
import { Card } from "@/components/ui";
import { listPlans } from "@/server/services/platform";

const KINDS = ["branches", "staff", "products"] as const;

// Public plan catalogue (PRD P-2). Billing is manual in the MVP, so there is no checkout here. The
// sign-up button sits on the plan every new store starts on (D-024).
export default async function PricingPage() {
  const [t, plans] = await Promise.all([getTranslations("pricing"), listPlans()]);
  const shown = plans.filter((p) => p.isPublic);
  return (
    <PublicShell header={<TopBar />} footer={<SiteFooter />} kicker="Nasiya" title={t("title")} lead={t("lead")}>
      <ul className="grid items-start gap-4 sm:grid-cols-3">
        {shown.map((p) => (
          <li key={p.key}>
            <Card className="relative overflow-hidden lg:p-7">
              {p.key === "starter" && <span aria-hidden className="glow -bottom-32 left-1/2 size-80 -translate-x-1/2" />}
              <h2 className="relative text-[28px] leading-none font-light">{p.name}</h2>
              <p className="relative mt-3 text-soft">
                {p.priceUzs === null ? t("askPrice") : <Uzs value={p.priceUzs} />} {p.priceUzs !== null && <span className="text-xs text-dim">{t("perMonth")}</span>}
              </p>
              <ul className="relative mt-6 space-y-3 border-t border-line pt-6 text-[15px]">
                {KINDS.map((k) => (
                  <li key={k} className="flex items-center gap-2">
                    <Check aria-hidden className="size-4 text-up" />
                    {p.limits[k] === null ? t(`unlimited.${k}`) : t(`limit.${k}`, { count: p.limits[k] })}
                  </li>
                ))}
              </ul>
              {p.key === "starter" && (
                <div className="relative mt-8">
                  <Link href="/sign-up" className="btn-violet h-11 w-full text-base">
                    {t("start")}
                    <ArrowUpRight aria-hidden className="size-4" />
                  </Link>
                  <p className="mt-3 text-center text-xs text-dim text-balance">{t("startsHere")}</p>
                </div>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </PublicShell>
  );
}
