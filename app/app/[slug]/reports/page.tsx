import { Download } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { DateRangeForm, EmptyRow, MoneyBars, SALE_TONE, Uzs } from "@/components/data";
import { Field, Form, Submit } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { FilterChips } from "@/components/store-nav";
import { Badge, Card, CardHeader, InfoTile, table } from "@/components/ui";
import { addDays, businessDate, formatDate, formatDateTime } from "@/lib/dates";
import { sum } from "@/lib/money";
import { dateRange } from "@/lib/validation";
import { requireMember } from "@/server/auth/session";
import { LIST_LIMIT } from "@/server/services/context";
import { listPayments, type PaymentMethod } from "@/server/services/payments";
import { collectionsReport, EXPORTS, receivablesReport, salesReport } from "@/server/services/reports";
import { listSales } from "@/server/services/sales";
import type { Membership } from "@/server/services/tenancy";
import { reconcileAction } from "../payments/actions";

const TABS = ["sales", "payments", "debt"] as const;
const FILTERS = ["all", "cash", "card", "transfer", "credit", "unreconciled"] as const;
type Filter = (typeof FILTERS)[number];
type Props = { member: Membership; base: string; from: string; to: string };

const pick = <T extends string>(all: readonly T[], value?: string) => all.find((x) => x === value) ?? all[0];

// Reports (PRD J): what was sold, what was paid and who owes, each with the documents behind it.
export default async function ReportsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; from?: string; to?: string; f?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const member = await requireMember(slug);
  const tab = pick(TABS, sp.tab);
  const filter = pick(FILTERS, sp.f);
  const today = businessDate();
  const { from, to } = dateRange(sp, today, addDays(today, -29));
  const [t, c] = await Promise.all([getTranslations("reports"), getTranslations("common")]);
  const base = `/app/${slug}`;
  const props = { member, base, from, to };

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")}>
        <div className="space-y-4">
          <FilterChips label={t("tabs")} items={TABS.map((x) => ({ href: `${base}/reports?${new URLSearchParams({ tab: x, from, to })}`, label: t(`tab.${x}`), active: x === tab }))} />
          {tab !== "debt" && (
            <DateRangeForm from={from} to={to} labels={{ from: c("from"), to: c("to"), apply: c("apply") }}>
              <input type="hidden" name="tab" value={tab} />
              {tab === "payments" && <input type="hidden" name="f" value={filter} />}
            </DateRangeForm>
          )}
        </div>
      </PageHero>
      <div className="mt-4 space-y-4">
        {tab === "sales" && <Sales {...props} />}
        {tab === "payments" && <Payments {...props} slug={slug} filter={filter} />}
        {tab === "debt" && <Debt {...props} />}
        <Card>
          <CardHeader title={t("export")} subtitle={t("exportLead", { from: formatDate(from), to: formatDate(to) })} />
          <div className="flex flex-wrap gap-2">
            {EXPORTS.map((kind) => (
              <a key={kind} href={`${base}/reports/export?${new URLSearchParams({ kind, from, to })}`} className="btn" download>
                <Download aria-hidden className="size-4" />
                {t(`exports.${kind}`)}
              </a>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

// The documents on the left, what they add up to on the right (first on small screens).
function Split({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 wide:grid-cols-3">
      <div className="min-w-0 space-y-4 wide:order-last">{side}</div>
      <div className="min-w-0 wide:col-span-2">{children}</div>
    </div>
  );
}

async function Limited({ rows }: { rows: number }) {
  const t = await getTranslations("reports");
  return rows < LIST_LIMIT ? null : <p className="mt-4 text-xs text-dim">{t("limited", { count: LIST_LIMIT })}</p>;
}

async function Sales({ member, base, from, to }: Props) {
  const [t, s, c, r, list] = await Promise.all([getTranslations("reports"), getTranslations("sales"), getTranslations("common"), salesReport(member, from, to), listSales(member, { from, to })]);
  return (
    <>
      <Card>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 mid:grid-cols-6">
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
          <InfoTile label={t("margin")}>
            <Uzs value={r.margin} />
          </InfoTile>
        </dl>
      </Card>
      <Split
        side={
          <>
            {r.byType.length > 0 && (
              <Card>
                <CardHeader title={t("byType")} />
                <MoneyBars items={r.byType.map((x) => ({ label: `${s(`types.${x.type}`)} · ${x.count}`, value: x.total }))} />
              </Card>
            )}
            {from !== to && (
              <Card>
                <CardHeader title={t("byDay")} subtitle={t("byDayLead")} />
                <MoneyBars items={r.byDay.slice(-14).map((d) => ({ label: formatDate(d.day), value: d.total }))} />
              </Card>
            )}
            <Card>
              <CardHeader title={t("topProducts")} />
              {r.topProducts.length === 0 && <p className="text-sm text-dim">{t("empty")}</p>}
              <ul className="divide-y divide-line text-sm">
                {r.topProducts.map((p) => (
                  <li key={`${p.name}-${p.variant}`} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block truncate">
                        {p.name} {p.variant}
                      </span>
                      <span className="block text-xs text-dim">
                        {t("pieces", { count: p.qty })} · {t("margin")}: <Uzs value={p.margin} />
                      </span>
                    </span>
                    <Uzs value={p.revenue} strong />
                  </li>
                ))}
              </ul>
            </Card>
          </>
        }
      >
        <Card>
          <CardHeader title={s("title")} subtitle={s("lead", { count: r.count })} />
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>№</th>
                  <th className={table.th}>{s("date")}</th>
                  <th className={table.th}>{s("type")}</th>
                  <th className={table.th}>{s("customer")}</th>
                  <th className={`${table.th} text-right`}>{s("total")}</th>
                  <th className={table.th}>{s("status")}</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && <EmptyRow colSpan={6}>{s("empty")}</EmptyRow>}
                {list.map((x) => (
                  <tr key={x.id} className={table.row}>
                    <td className={table.td}>
                      <Link href={`${base}/sales/${x.id}`} className="font-medium hover:underline">
                        №{x.number}
                      </Link>
                    </td>
                    <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(x.createdAt)}</td>
                    <td className={table.td}>
                      {s(`types.${x.type}`)}
                      {x.method && <span className="block text-xs text-dim">{c(`methods.${x.method}`)}</span>}
                    </td>
                    <td className={table.td}>{x.customerName ?? "—"}</td>
                    <td className={`${table.td} text-right`}>
                      <Uzs value={x.total} strong />
                    </td>
                    <td className={table.td}>
                      <Badge tone={SALE_TONE[x.status]} dot>
                        {s(`statuses.${x.status}`)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Limited rows={list.length} />
        </Card>
      </Split>
    </>
  );
}

async function Payments({ member, base, slug, from, to, filter }: Props & { slug: string; filter: Filter }) {
  const reconciling = filter === "unreconciled";
  const method = filter === "all" || filter === "unreconciled" ? undefined : (filter satisfies PaymentMethod);
  const [t, p, c, r, list] = await Promise.all([getTranslations("reports"), getTranslations("payments"), getTranslations("common"), collectionsReport(member, from, to), listPayments(member, { from, to, method, unreconciled: reconciling })]);
  const live = list.filter((x) => !x.reversed);

  const rows = (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            {reconciling && (
              <th className={table.th}>
                <span className="sr-only">{p("select")}</span>
              </th>
            )}
            <th className={table.th}>№</th>
            <th className={table.th}>{p("date")}</th>
            <th className={table.th}>{p("customer")}</th>
            <th className={table.th}>{p("agreement")}</th>
            <th className={table.th}>{p("method")}</th>
            <th className={`${table.th} text-right`}>{p("amount")}</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 && <EmptyRow colSpan={6}>{p("empty")}</EmptyRow>}
          {list.map((x) => (
            <tr key={x.id} className={table.row}>
              {reconciling && (
                <td className={table.td}>
                  <input type="checkbox" name="paymentIds" value={x.id} aria-label={p("selectPayment", { number: x.number })} className="checkbox" />
                </td>
              )}
              <td className={table.td}>
                <Link href={`${base}/payments/${x.id}`} className="mr-2 font-medium hover:underline">
                  №{x.number}
                </Link>
                {x.reversed && <Badge tone="gray">{p("reversed")}</Badge>}
                {x.reconciled && <Badge tone="green">{p("reconciled")}</Badge>}
              </td>
              <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(x.receivedAt)}</td>
              <td className={table.td}>{x.customerName}</td>
              <td className={table.td}>
                <Link href={`${base}/agreements/${x.agreementId}`} className="hover:underline">
                  №{x.agreementNumber}
                </Link>
              </td>
              <td className={table.td}>
                {c(`methods.${x.method}`)}
                {x.reference && <span className="block font-mono text-xs text-dim">{x.reference}</span>}
              </td>
              <td className={`${table.td} text-right ${x.reversed ? "text-faint line-through" : ""}`}>
                <Uzs value={x.amount} strong />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <Split
      side={
        <>
          <Card>
            <CardHeader title={t("collected")} subtitle={t("collectedLead")} />
            <p className="mb-4 text-3xl font-medium">
              <Uzs value={r.total} />
            </p>
            <MoneyBars items={r.byMethod.map((m) => ({ label: c(`methods.${m.method}`), value: m.total }))} />
            <dl className="mt-4 grid grid-cols-2 gap-3">
              <InfoTile label={t("reversedPayments", { count: r.reversed.count })}>
                <Uzs value={r.reversed.total} />
              </InfoTile>
              <InfoTile label={t("refunds")}>
                <Uzs value={r.refunded} />
              </InfoTile>
            </dl>
          </Card>
          {r.cashSales.length > 0 && (
            <Card>
              <CardHeader title={t("cashSales")} subtitle={t("cashSalesLead")} />
              <MoneyBars items={r.cashSales.map((x) => ({ label: x.method ? c(`methods.${x.method}`) : "—", value: x.total }))} />
            </Card>
          )}
        </>
      }
    >
      <Card>
        <CardHeader
          title={p("title")}
          subtitle={p("lead", { count: live.length })}
          action={
            filter !== "all" && (
              <p className="text-lg font-medium">
                <Uzs value={sum(live.map((x) => x.amount))} />
              </p>
            )
          }
        />
        <div className="mb-4">
          <FilterChips
            label={p("filter")}
            items={FILTERS.map((f) => ({
              href: `${base}/reports?${new URLSearchParams({ tab: "payments", from, to, f })}`,
              label: f === "all" ? c("all") : f === "unreconciled" ? p("unreconciled") : c(`methods.${f}`),
              active: f === filter,
            }))}
          />
        </div>
        {reconciling && list.length > 0 ? (
          <Form action={reconcileAction.bind(null, slug)}>
            <p className="text-sm text-dim">{p("reconcileLead")}</p>
            {rows}
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-64">
                <Field name="statementRef" label={p("statementRef")} />
              </div>
              <Submit>{p("reconcile")}</Submit>
            </div>
          </Form>
        ) : (
          rows
        )}
        <Limited rows={list.length} />
      </Card>
    </Split>
  );
}

async function Debt({ member, base }: Props) {
  const [t, r] = await Promise.all([getTranslations("reports"), receivablesReport(member)]);
  return (
    <>
      <Card>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 mid:grid-cols-6">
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
                    <Link href={`${base}/agreements/${w.id}`} className="font-medium hover:underline">
                      №{w.number}
                    </Link>
                  </td>
                  <td className={table.td}>{w.customerName}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{w.daysLate}</td>
                  <td className={`${table.td} text-right text-down`}>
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
