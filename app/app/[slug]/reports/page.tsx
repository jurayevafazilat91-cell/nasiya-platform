import { Download } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DateRangeForm, EmptyRow, MoneyBars, Uzs } from "@/components/data";
import { PageHero } from "@/components/page-hero";
import { FilterChips } from "@/components/store-nav";
import { Card, CardHeader, InfoTile, table } from "@/components/ui";
import { addDays, businessDate, formatDate } from "@/lib/dates";
import { dateRange } from "@/lib/validation";
import { requireAny } from "@/server/auth/session";
import { collectionsReport, EXPORTS, inventoryReport, pq294Report, receivablesReport, salesReport } from "@/server/services/reports";
import type { Membership } from "@/server/services/tenancy";

const TABS = ["sales", "collections", "receivables", "inventory", "pq294"] as const;
type Tab = (typeof TABS)[number];
type Props = { member: Membership; slug: string; from: string; to: string };

// Reports (PRD J-1…J-5). A cashier with report.view sees collections only.
export default async function ReportsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; from?: string; to?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const member = await requireAny(slug, "report.view", "report.full");
  const full = member.permissions.has("report.full");
  const tabs = TABS.filter((x) => full || x === "collections");
  const tab: Tab = tabs.includes(sp.tab as Tab) ? (sp.tab as Tab) : tabs[0];
  const today = businessDate();
  const { from, to } = dateRange(sp, today, addDays(today, -29));
  const [t, c] = await Promise.all([getTranslations("reports"), getTranslations("common")]);
  const base = `/app/${slug}/reports`;
  const href = (x: string) => `${base}?${new URLSearchParams({ tab: x, from, to })}`;
  const dated = tab === "sales" || tab === "collections" || tab === "pq294";
  const props = { member, slug, from, to };

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")}>
        <div className="space-y-4">
          <FilterChips label={t("tabs")} items={tabs.map((x) => ({ href: href(x), label: t(`tab.${x}`), active: x === tab }))} />
          {dated && (
            <DateRangeForm from={from} to={to} labels={{ from: c("from"), to: c("to"), apply: c("apply") }}>
              <input type="hidden" name="tab" value={tab} />
            </DateRangeForm>
          )}
        </div>
      </PageHero>
      <div className="mt-4 space-y-4">
        {tab === "sales" && <Sales {...props} />}
        {tab === "collections" && <Collections {...props} />}
        {tab === "receivables" && <Receivables {...props} />}
        {tab === "inventory" && <Inventory {...props} />}
        {tab === "pq294" && <Pq294 {...props} />}
        {member.permissions.has("export.data") && (
          <Card>
            <CardHeader title={t("export")} subtitle={t("exportLead", { from: formatDate(from), to: formatDate(to) })} />
            <div className="flex flex-wrap gap-2">
              {EXPORTS.map((kind) => (
                <a key={kind} href={`${base}/export?${new URLSearchParams({ kind, from, to })}`} className="pressable inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold hover:bg-muted" download>
                  <Download aria-hidden className="size-4" />
                  {t(`exports.${kind}`)}
                </a>
              ))}
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

async function Sales({ member, from, to }: Props) {
  const [t, s, r] = await Promise.all([getTranslations("reports"), getTranslations("sales"), salesReport(member, from, to)]);
  return (
    <>
      <Card>
        <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <InfoTile label={t("count")}>{r.count}</InfoTile>
          <InfoTile label={t("gross")}>
            <Uzs value={r.subtotal} />
          </InfoTile>
          <InfoTile label={t("discounts")}>
            <Uzs value={r.discount} />
          </InfoTile>
          <InfoTile label={t("returned")}>
            <Uzs value={r.returned} />
          </InfoTile>
          <InfoTile label={t("net")}>
            <Uzs value={r.net} />
          </InfoTile>
          <InfoTile label={t("margin")}>{r.margin === null ? "—" : <Uzs value={r.margin} />}</InfoTile>
        </dl>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("byDay")} subtitle={t("byDayLead")} />
          <MoneyBars items={r.byDay.slice(-14).map((d) => ({ label: formatDate(d.day), value: d.total }))} />
        </Card>
        <Card>
          <CardHeader title={t("bySeller")} />
          <MoneyBars items={r.bySeller.map((x) => ({ label: x.name, value: x.total }))} />
          <ul className="mt-4 flex flex-wrap gap-3 text-sm">
            {r.byType.map((x) => (
              <li key={x.type} className="rounded-xl bg-muted px-3 py-2">
                {s(`types.${x.type}`)}: <b>{x.count}</b> · <Uzs value={x.total} />
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card>
        <CardHeader title={t("topProducts")} />
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>{t("product")}</th>
                <th className={`${table.th} text-right`}>{t("qty")}</th>
                <th className={`${table.th} text-right`}>{t("revenue")}</th>
                <th className={`${table.th} text-right`}>{t("margin")}</th>
              </tr>
            </thead>
            <tbody>
              {r.topProducts.length === 0 && <EmptyRow colSpan={4}>{t("empty")}</EmptyRow>}
              {r.topProducts.map((p) => (
                <tr key={`${p.name}-${p.variant}`} className={table.row}>
                  <td className={table.td}>
                    {p.name} {p.variant}
                  </td>
                  <td className={`${table.td} text-right tabular-nums`}>{p.qty}</td>
                  <td className={`${table.td} text-right`}>
                    <Uzs value={p.revenue} strong />
                  </td>
                  <td className={`${table.td} text-right`}>{p.margin === null ? "—" : <Uzs value={p.margin} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

async function Collections({ member, from, to }: Props) {
  const [t, c, r] = await Promise.all([getTranslations("reports"), getTranslations("common"), collectionsReport(member, from, to)]);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader title={t("collected")} subtitle={t("collectedLead")} />
        <p className="mb-4 text-3xl font-bold">
          <Uzs value={r.total} />
        </p>
        <MoneyBars items={r.byMethod.map((m) => ({ label: c(`methods.${m.method}`), value: m.total }))} />
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <InfoTile label={t("reversedPayments", { count: r.reversed.count })}>
            <Uzs value={r.reversed.total} />
          </InfoTile>
          <InfoTile label={t("refunds")}>
            <Uzs value={r.refunded} />
          </InfoTile>
        </dl>
      </Card>
      <Card>
        <CardHeader title={t("byCashier")} />
        <MoneyBars items={r.byCashier.map((x) => ({ label: x.name, value: x.total }))} />
        <h3 className="mt-6 mb-2 text-sm font-bold">{t("cashSales")}</h3>
        <MoneyBars items={r.cashSales.map((x) => ({ label: x.method ? c(`methods.${x.method}`) : "—", value: x.total }))} />
      </Card>
    </div>
  );
}

async function Receivables({ member, slug }: Props) {
  const [t, r] = await Promise.all([getTranslations("reports"), receivablesReport(member)]);
  return (
    <>
      <Card>
        <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <InfoTile label={t("receivable")}>
            <Uzs value={r.receivable} />
          </InfoTile>
          <InfoTile label={t("overdue")}>
            <Uzs value={r.overdue} />
          </InfoTile>
          <InfoTile label={t("overdueAgreements")}>
            {r.overdueAgreements} / {r.activeAgreements}
          </InfoTile>
          <InfoTile label={t("aging.d1_7")}>
            <Uzs value={r.aging.d1_7} />
          </InfoTile>
          <InfoTile label={t("aging.d8_30")}>
            <Uzs value={r.aging.d8_30} />
          </InfoTile>
          <InfoTile label={t("aging.d31")}>
            <Uzs value={r.aging.d31} />
          </InfoTile>
        </dl>
      </Card>
      <Card>
        <CardHeader title={t("worst")} />
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>№</th>
                <th className={table.th}>{t("customer")}</th>
                <th className={`${table.th} text-right`}>{t("daysLate")}</th>
                <th className={`${table.th} text-right`}>{t("overdue")}</th>
              </tr>
            </thead>
            <tbody>
              {r.worst.length === 0 && <EmptyRow colSpan={4}>{t("noOverdue")}</EmptyRow>}
              {r.worst.map((w) => (
                <tr key={w.id} className={table.row}>
                  <td className={table.td}>
                    <Link href={`/app/${slug}/agreements/${w.id}`} className="font-bold hover:underline">
                      №{w.number}
                    </Link>
                  </td>
                  <td className={table.td}>{w.customerName}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{w.daysLate}</td>
                  <td className={`${table.td} text-right text-rose-600`}>
                    <Uzs value={w.overdue} strong />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

async function Inventory({ member }: Props) {
  const [t, r] = await Promise.all([getTranslations("reports"), inventoryReport(member)]);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader title={t("stockByBranch")} subtitle={t("inTransit", { count: r.inTransit })} />
        <ul className="divide-y divide-slate-100 text-sm">
          {r.byBranch.length === 0 && <li className="py-2 text-slate-500">{t("empty")}</li>}
          {r.byBranch.map((b) => (
            <li key={b.branchName} className="flex justify-between gap-3 py-2">
              <span>{b.branchName}</span>
              <span>
                <b className="tabular-nums">{b.items}</b>
                {b.value !== null && (
                  <span className="text-slate-500">
                    {" "}
                    · <Uzs value={b.value} />
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <CardHeader title={t("lowStock")} />
        <ul className="divide-y divide-slate-100 text-sm">
          {r.low.length === 0 && <li className="py-2 text-slate-500">{t("noLowStock")}</li>}
          {r.low.map((l, i) => (
            <li key={i} className="flex justify-between gap-3 py-2">
              <span>
                {l.name} {l.variant} <span className="text-slate-500">· {l.branchName}</span>
              </span>
              <span className="font-bold text-rose-600 tabular-nums">
                {l.onHand} / {l.lowStock}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

async function Pq294({ member, from, to }: Props) {
  const [t, a, r] = await Promise.all([getTranslations("reports"), getTranslations("agreements"), pq294Report(member, from, to)]);
  return (
    <Card>
      <CardHeader title={t("pq294Title")} subtitle={t("pq294Lead")} />
      <dl className="grid gap-3 sm:grid-cols-5">
        <InfoTile label={t("agreements")}>{r.total}</InfoTile>
        <InfoTile label={t("withWarnings")}>{r.withWarnings}</InfoTile>
        <InfoTile label={a("pq294.term")}>{r.term}</InfoTile>
        <InfoTile label={a("pq294.priceCap")}>{r.priceCap}</InfoTile>
        <InfoTile label={a("pq294.markupCap")}>{r.markupCap}</InfoTile>
      </dl>
    </Card>
  );
}
