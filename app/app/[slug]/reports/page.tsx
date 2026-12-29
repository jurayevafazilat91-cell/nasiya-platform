import { Banknote, Download, ShoppingBag, Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { DateRangeForm } from "@/components/data";
import { PageHero } from "@/components/page-hero";
import { FilterChips } from "@/components/store-nav";
import { Badge, Card } from "@/components/ui";
import { addDays, businessDate, formatDate, formatNamed, formatRange } from "@/lib/dates";
import { titled } from "@/lib/title";
import { dateRange } from "@/lib/validation";
import { requireMember } from "@/server/auth/session";
import { EXPORTS } from "@/server/services/reports";
import { Debt } from "./debt";
import { FILTERS, Payments } from "./payments";
import { Sales } from "./sales";

export const generateMetadata = titled("storeNav.reports");

const TABS = { sales: ShoppingBag, payments: Banknote, debt: Wallet };
const TAB_KEYS = ["sales", "payments", "debt"] as const;
const EXPORT_INK = { sales: "text-brand-300", payments: "text-up", agreements: "text-today" };

const pick = <T extends string>(all: readonly T[], value?: string) => all.find((x) => x === value) ?? all[0];

// Reports (PRD J): what was sold, what was paid and who owes, each with the documents behind it.
export default async function ReportsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; from?: string; to?: string; f?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const member = await requireMember(slug);
  const tab = pick(TAB_KEYS, sp.tab);
  const filter = pick(FILTERS, sp.f);
  const today = businessDate();
  const { from, to } = dateRange(sp, today, addDays(today, -29));
  const [t, c, locale] = await Promise.all([getTranslations("reports"), getTranslations("common"), getLocale()]);
  const base = `/app/${slug}`;
  const props = { member, slug, base, from, to };
  const debt = tab === "debt"; // always as of today, whatever the period

  return (
    <>
      <PageHero
        title={t("title")}
        badge={
          <span className="rounded-full border border-line bg-inset px-3 py-1 text-xs text-dim tabular-nums">
            {formatDate(today)} · <span className="inline-block first-letter:uppercase">{formatNamed(today, "weekday", locale)}</span>
          </span>
        }
      />
      <div className="space-y-3">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h2 className="text-[22px] leading-tight font-medium sm:text-[26px]">{t("headline")}</h2>
                <Badge tone="violet">{debt ? t("asOf", { date: formatDate(today) }) : formatRange(from, to)}</Badge>
              </div>
              <p className="mt-1.5 text-sm text-dim text-pretty">{t(debt ? "debtLead" : "lead")}</p>
            </div>
            <FilterChips
              boxed
              label={t("tabs")}
              items={TAB_KEYS.map((x) => {
                const Icon = TABS[x];
                return { href: `${base}/reports?${new URLSearchParams({ tab: x, from, to })}`, label: t(`tab.${x}`), icon: <Icon aria-hidden className="size-4" />, active: x === tab };
              })}
            />
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
            <DateRangeForm key={`${from} ${to}`} from={from} to={to} labels={{ from: c("from"), to: c("to"), apply: c("apply") }}>
              <input type="hidden" name="tab" value={tab} />
              {tab === "payments" && <input type="hidden" name="f" value={filter} />}
            </DateRangeForm>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-dim max-sm:w-full">{t("export")}:</span>
              {EXPORTS.map((kind) => (
                <a key={kind} href={`${base}/reports/export?${new URLSearchParams({ kind, from, to })}`} className="btn gap-1.5 rounded-full px-3 py-1.5 text-xs max-sm:px-2.5" download>
                  <Download aria-hidden className={`size-3.5 ${EXPORT_INK[kind]}`} />
                  {t(`exports.${kind}`)}
                </a>
              ))}
            </div>
          </div>
        </Card>
        {tab === "sales" && <Sales {...props} />}
        {tab === "payments" && <Payments {...props} filter={filter} />}
        {tab === "debt" && <Debt {...props} />}
        <p className="px-1 text-xs text-dim">{t("exportLead", { range: formatRange(from, to) })}</p>
      </div>
    </>
  );
}
