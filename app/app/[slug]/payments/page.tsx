import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DateRangeForm, EmptyRow, Uzs } from "@/components/data";
import { Field, Form, Submit } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { FilterChips } from "@/components/store-nav";
import { Badge, Card, table } from "@/components/ui";
import { addDays, businessDate, formatDateTime } from "@/lib/dates";
import { sum } from "@/lib/money";
import { dateRange } from "@/lib/validation";
import { requireAny } from "@/server/auth/session";
import { listPayments, PAYMENT_READERS, type PaymentMethod } from "@/server/services/payments";
import { reconcileAction } from "./actions";

const FILTERS = ["all", "cash", "card", "transfer", "credit", "unreconciled"] as const;
type Filter = (typeof FILTERS)[number];

export default async function PaymentsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; to?: string; f?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const member = await requireAny(slug, ...PAYMENT_READERS);
  const today = businessDate();
  const canReconcile = member.permissions.has("payment.reverse");
  const filter: Filter = (FILTERS as readonly string[]).includes(sp.f ?? "") && (sp.f !== "unreconciled" || canReconcile) ? (sp.f as Filter) : "all";
  // Reconciliation looks back a month by default; other views show today.
  const { from, to } = dateRange(sp, today, filter === "unreconciled" ? addDays(today, -30) : today);
  const [t, c, list] = await Promise.all([
    getTranslations("payments"),
    getTranslations("common"),
    listPayments(member, { from, to, method: filter !== "all" && filter !== "unreconciled" ? (filter as PaymentMethod) : undefined, unreconciled: filter === "unreconciled" }),
  ]);
  const base = `/app/${slug}`;
  const href = (f: string) => `${base}/payments?${new URLSearchParams({ from, to, f })}`;
  const live = list.filter((p) => !p.reversed);
  const reconciling = filter === "unreconciled";

  const rows = (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            {reconciling && (
              <th className={table.th}>
                <span className="sr-only">{t("select")}</span>
              </th>
            )}
            <th className={table.th}>№</th>
            <th className={table.th}>{t("date")}</th>
            <th className={table.th}>{t("customer")}</th>
            <th className={table.th}>{t("agreement")}</th>
            <th className={table.th}>{t("method")}</th>
            <th className={table.th}>{t("cashier")}</th>
            <th className={`${table.th} text-right`}>{t("amount")}</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 && <EmptyRow colSpan={reconciling ? 8 : 7}>{t("empty")}</EmptyRow>}
          {list.map((p) => (
            <tr key={p.id} className={table.row}>
              {reconciling && (
                <td className={table.td}>
                  <input type="checkbox" name="paymentIds" value={p.id} aria-label={t("selectPayment", { number: p.number })} className="checkbox" />
                </td>
              )}
              <td className={table.td}>
                <Link href={`${base}/payments/${p.id}`} className="mr-2 font-bold hover:underline">
                  №{p.number}
                </Link>
                {p.reversed && <Badge tone="gray">{t("reversed")}</Badge>}
                {p.reconciled && <Badge tone="green">{t("reconciled")}</Badge>}
              </td>
              <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(p.receivedAt)}</td>
              <td className={table.td}>{p.customerName}</td>
              <td className={table.td}>
                <Link href={`${base}/agreements/${p.agreementId}`} className="hover:underline">
                  №{p.agreementNumber}
                </Link>
              </td>
              <td className={table.td}>
                {c(`methods.${p.method}`)}
                {p.reference && <span className="block font-mono text-xs text-slate-500">{p.reference}</span>}
              </td>
              <td className={table.td}>{p.cashierName ?? "—"}</td>
              <td className={`${table.td} text-right ${p.reversed ? "text-slate-400 line-through" : ""}`}>
                <Uzs value={p.amount} strong />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <PageHero title={t("title")} lead={t("lead", { count: live.length })}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <DateRangeForm from={from} to={to} labels={{ from: c("from"), to: c("to"), apply: c("apply") }}>
              <input type="hidden" name="f" value={filter} />
            </DateRangeForm>
            <p className="text-2xl font-bold text-white">
              {/* Paying from credit moves no new money: it was counted when the overpayment came in. */}
              <Uzs value={sum(live.filter((p) => p.method !== "credit").map((p) => p.amount))} />
            </p>
          </div>
          <FilterChips
            label={t("filter")}
            items={FILTERS.filter((f) => f !== "unreconciled" || canReconcile).map((f) => ({ href: href(f), label: f === "all" ? c("all") : f === "unreconciled" ? t("unreconciled") : c(`methods.${f}`), count: f === filter ? list.length : undefined, active: f === filter }))}
          />
        </div>
      </PageHero>
      <Card className="mt-4">
        {reconciling && list.length > 0 ? (
          <Form action={reconcileAction.bind(null, slug)}>
            <p className="text-sm text-slate-500">{t("reconcileLead")}</p>
            {rows}
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-64">
                <Field name="statementRef" label={t("statementRef")} />
              </div>
              <Submit>{t("reconcile")}</Submit>
            </div>
          </Form>
        ) : (
          rows
        )}
      </Card>
    </>
  );
}
