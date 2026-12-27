import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyRow, Uzs } from "@/components/data";
import { Field, Form, Submit } from "@/components/form";
import { FilterChips } from "@/components/store-nav";
import { Badge, Card, CardHeader, InfoTile, table } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { listPayments, type PaymentMethod } from "@/server/services/payments";
import { collectionsReport } from "@/server/services/reports";
import { reconcileAction } from "../payments/actions";
import { Limited, METHOD, Parts, type Props, Split, StackedBar } from "./parts";

export const FILTERS = ["all", "cash", "card", "transfer", "credit", "unreconciled"] as const;
export type Filter = (typeof FILTERS)[number];

export async function Payments({ member, base, slug, from, to, filter }: Props & { filter: Filter }) {
  const reconciling = filter === "unreconciled";
  const method = filter === "all" || filter === "unreconciled" ? undefined : (filter satisfies PaymentMethod);
  const [t, p, c, r, list] = await Promise.all([getTranslations("reports"), getTranslations("payments"), getTranslations("common"), collectionsReport(member, from, to), listPayments(member, { from, to, method, unreconciled: reconciling })]);
  const shown = r.listed[filter] ?? { count: 0, total: 0n };
  const parts = r.byMethod.map((m) => ({ label: c(`methods.${m.method}`), value: m.total, color: METHOD[m.method].color }));

  const rows = (
    <div className={table.wrap}>
      <table className={`${table.table} min-w-0! max-sm:[&_:is(td,th)]:px-2`}>
        <thead>
          <tr>
            {reconciling && (
              <th className={table.th}>
                <span className="sr-only">{p("select")}</span>
              </th>
            )}
            <th className={`${table.th} hidden mid:table-cell`}>№</th>
            <th className={`${table.th} ${reconciling ? "" : "max-sm:rounded-l-lg"}`}>{t("buyerAndDate")}</th>
            <th className={`${table.th} hidden mid:table-cell`}>{p("agreement")}</th>
            <th className={`${table.th} hidden mid:table-cell`}>{p("method")}</th>
            <th className={`${table.th} text-right`}>{p("amount")}</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 && <EmptyRow colSpan={reconciling ? 6 : 5}>{p("empty")}</EmptyRow>}
          {list.map((x) => {
            const number = (
              <Link href={`${base}/payments/${x.id}`} className="rounded text-dim tabular-nums hover:text-white hover:underline">
                №{x.number}
              </Link>
            );
            const agreement = (
              <Link href={`${base}/agreements/${x.agreementId}`} className="rounded text-dim tabular-nums hover:text-white hover:underline">
                №{x.agreementNumber}
              </Link>
            );
            const how = (
              <>
                <Badge tone={METHOD[x.method].tone}>{c(`methods.${x.method}`)}</Badge>
                {x.reference && <span className="mt-1 block font-mono text-xs break-all text-dim">{x.reference}</span>}
              </>
            );
            return (
              <tr key={x.id} className={table.row}>
                {reconciling && (
                  <td className={table.td}>
                    <input type="checkbox" name="paymentIds" value={x.id} aria-label={p("selectPayment", { number: x.number })} className="checkbox" />
                  </td>
                )}
                <td className={`${table.td} hidden mid:table-cell`}>{number}</td>
                <td className={table.td}>
                  <span className="block font-medium">{x.customerName}</span>
                  <span className="block text-xs whitespace-nowrap text-dim tabular-nums">
                    <span className="mid:hidden">{number} · </span>
                    {formatDateTime(x.receivedAt)}
                  </span>
                  <span className="block text-xs text-dim mid:hidden">
                    {p("agreement")} {agreement}
                  </span>
                  {(x.reversed || x.reconciled) && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {x.reversed && <Badge tone="gray">{p("reversed")}</Badge>}
                      {x.reconciled && <Badge tone="green">{p("reconciled")}</Badge>}
                    </span>
                  )}
                </td>
                <td className={`${table.td} hidden mid:table-cell`}>{agreement}</td>
                <td className={`${table.td} hidden mid:table-cell`}>{how}</td>
                <td className={`${table.td} text-right`}>
                  <span className={x.reversed ? "text-faint line-through" : ""}>
                    <Uzs value={x.amount} strong />
                  </span>
                  <span className="mt-1.5 block mid:hidden">{how}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <Split
      side={
        <>
          <Card>
            <h2 className="text-sm text-dim">{t("collected")}</h2>
            <p className="mt-1 text-[28px] leading-tight font-medium">
              <Uzs value={r.total} />
            </p>
            <p className="mt-1.5 mb-4 text-xs text-dim text-pretty">{t("collectedLead")}</p>
            {parts.length > 0 && (
              <div className="space-y-3">
                <StackedBar parts={parts} />
                <Parts items={parts} boxed />
              </div>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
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
              <Parts items={r.cashSales.map((x) => ({ label: c(`methods.${x.method ?? "cash"}`), value: x.total, color: METHOD[x.method ?? "cash"].color }))} boxed />
            </Card>
          )}
        </>
      }
    >
      <Card>
        <CardHeader
          title={p("title")}
          subtitle={p("lead", { count: shown.count })}
          action={
            <Badge tone="green">
              <Uzs value={shown.total} />
            </Badge>
          }
        />
        <div className="mb-4">
          <FilterChips
            label={p("filter")}
            items={FILTERS.map((f) => {
              const name = f === "all" ? c("all") : f === "unreconciled" ? p("unreconciled") : c(`methods.${f}`);
              const count = r.listed[f]?.count;
              return { href: `${base}/reports?${new URLSearchParams({ tab: "payments", from, to, f })}`, label: count ? `${name} (${count})` : name, active: f === filter };
            })}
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
