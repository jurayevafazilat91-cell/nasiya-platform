import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { requireAny } from "@/server/auth/session";
import { planOverview } from "@/server/services/settings";

const KINDS = ["branches", "staff", "products"] as const;

// The store's plan and usage (PRD P-2). Billing is manual in the MVP: the platform admin sets the
// plan; the owner sees limits here and contacts support to change it.
export default async function PlanPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireAny(slug, "store.settings", "billing.manage");
  const [t, { plan, usage }] = await Promise.all([getTranslations("plan"), planOverview(member)]);

  return (
    <>
      <PageHero
        title={t("title")}
        lead={t("lead")}
        badge={
          <Badge tone={plan.status === "active" ? "green" : plan.status === "trial" ? "blue" : "amber"} dot>
            {t(`statuses.${plan.status}`)}
          </Badge>
        }
      />
      <Card className="mt-4 max-w-3xl">
        <CardHeader title={plan.name} subtitle={plan.periodEnd ? t("periodEnd", { date: formatDate(plan.periodEnd) }) : t("noPeriod")} />
        <ul className="space-y-4">
          {KINDS.map((k) => {
            const limit = plan.limits?.[k] ?? null;
            const used = usage[k];
            const share = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
            return (
              <li key={k}>
                <div className="flex justify-between text-sm">
                  <span className="font-semibold">{t(`kinds.${k}`)}</span>
                  <span className="tabular-nums">{limit === null ? t("unlimited", { used }) : t("usage", { used, limit })}</span>
                </div>
                {limit !== null && (
                  <div role="progressbar" aria-label={t(`kinds.${k}`)} aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${share >= 100 ? "bg-rose-500" : share >= 80 ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: `${share}%` }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-6 text-sm text-slate-500">
          {t("change")}{" "}
          <Link href="/pricing" className="font-semibold text-brand-700 hover:underline">
            {t("pricing")}
          </Link>
        </p>
      </Card>
    </>
  );
}
