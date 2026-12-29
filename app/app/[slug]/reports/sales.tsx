import { ChartLine, Landmark, PiggyBank, Receipt, Tag, Undo2 } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DayBars, short } from "@/components/charts";
import { EmptyRow, SALE_TONE, Uzs } from "@/components/data";
import { Avatar, Badge, Card, CardHeader, table } from "@/components/ui";
import { formatDate, formatDateTime, formatRange } from "@/lib/dates";
import { formatUzs, share, sum } from "@/lib/money";
import { LIST_LIMIT } from "@/server/services/context";
import { quarterReport, salesReport } from "@/server/services/reports";
import { listSales } from "@/server/services/sales";
import { Limited, Meter, Parts, type Props, Split, Stat, Stats } from "./parts";
import { Registry } from "./registry";

const DAYS = 14; // columns of the chart
const BEST = 5; // days named below it

export async function Sales({ member, base, from, to }: Props) {
  const [t, s, c, o, r, list, quarters] = await Promise.all([getTranslations("reports"), getTranslations("sales"), getTranslations("common"), getTranslations("overview"), salesReport(member, from, to), listSales(member, { from, to }), quarterReport(member)]);
  const typeOf = (type: "installment" | "cash") => r.byType.find((x) => x.type === type) ?? { count: 0, total: 0n };
  const lately = r.byDay.slice(-DAYS);
  const best = lately.filter((d) => d.count > 0).sort((a, b) => (a.total < b.total ? 1 : a.total > b.total ? -1 : 0));
  const buyer = (name: string | null) => name ?? o("walkIn");

  return (
    <>
      <Stats>
        <Stat label={t("count")} note={t("countNote", { count: typeOf("installment").count })} icon={Receipt}>
          {r.count}
        </Stat>
        <Stat label={t("gross")} note="UZS" icon={ChartLine}>
          {formatUzs(r.subtotal)}
        </Stat>
        <Stat label={t("discounts")} note="UZS" icon={Tag}>
          {formatUzs(r.discount)}
        </Stat>
        <Stat label={t("returned")} note="UZS" icon={Undo2}>
          {formatUzs(r.returned)}
        </Stat>
        <Stat label={t("net")} note={r.subtotal > 0n ? `UZS · ${share(r.net, r.subtotal)}%` : "UZS"} icon={Landmark} look="violet">
          {formatUzs(r.net)}
        </Stat>
        <Stat label={t("margin")} note={r.revenue > 0n ? t("marginNote", { percent: `${r.margin > 0n ? "+" : ""}${share(r.margin, r.revenue)}` }) : "UZS"} icon={PiggyBank} look={r.margin > 0n ? "good" : r.margin < 0n ? "bad" : "plain"}>
          {formatUzs(r.margin)}
        </Stat>
      </Stats>
      <Split
        side={
          <>
            {r.count > 0 && (
              <Card>
                <CardHeader title={t("byType")} action={<span className="text-sm text-soft"><Uzs value={sum(r.byType.map((x) => x.total))} strong /></span>} />
                <Parts
                  items={[
                    { label: `${s("types.installment")} · ${t("saleCount", { count: typeOf("installment").count })}`, value: typeOf("installment").total, color: "bg-brand-500" },
                    { label: `${s("types.cash")} · ${t("saleCount", { count: typeOf("cash").count })}`, value: typeOf("cash").total, color: "bg-faint" },
                  ]}
                />
              </Card>
            )}
            {r.count > 0 && from !== to && (
              <Card>
                <CardHeader
                  title={t("byDay")}
                  subtitle={t("byDayLead", { count: lately.length, range: formatRange(lately[0].day, to) })}
                  action={<Badge tone="violet"><Uzs value={sum(lately.map((d) => d.total))} /></Badge>}
                />
                <div className="rounded-xl border border-line bg-canvas p-3">
                  <DayBars
                    bars={lately.map((d) => ({
                      label: d.day.slice(8),
                      value: Number(d.total),
                      tip: (
                        <>
                          <span className="block text-dim">{formatDate(d.day)}</span>
                          <span className="mt-1 block text-white tabular-nums">{formatUzs(d.total)} UZS</span>
                          {d.count > 0 && <span className="mt-1 block text-dim">{t("saleCount", { count: d.count })}</span>}
                        </>
                      ),
                    }))}
                    summary={lately.map((d) => `${formatDate(d.day)}: ${formatUzs(d.total)} UZS`).join(", ")}
                  />
                  <p className="mt-3 flex justify-between gap-2 border-t border-line pt-2.5 text-[11px] text-dim tabular-nums">
                    <span>{formatDate(lately[0].day).slice(0, 5)}</span>
                    {best.length > 0 && <span className="text-center">{t("bestDay", { day: formatDate(best[0].day).slice(0, 5), sum: short(Number(best[0].total)) })}</span>}
                    <span>{formatDate(to).slice(0, 5)}</span>
                  </p>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {best.slice(0, BEST).map((d) => (
                    <li key={d.day} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-full border border-line bg-canvas px-3.5 py-1.5 text-xs">
                      <span className="font-medium tabular-nums">{formatDate(d.day)}</span>
                      <span className="truncate text-center text-dim">{d.count === 1 ? buyer(d.customerName) : t("saleCount", { count: d.count })}</span>
                      <Uzs value={d.total} strong />
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <Registry quarters={quarters} />
          </>
        }
      >
        <Card>
          <CardHeader title={s("title")} subtitle={s("lead", { count: r.count })} action={list.length > 0 && list.length < LIST_LIMIT && list.every((x) => x.status === "completed") && <Badge tone="green">{t("allCompleted")}</Badge>} />
          {/* A long list scrolls by itself, so the products below stay within reach. */}
          <div className={`${table.wrap} calendar-scroll max-h-[40rem] overflow-y-auto! print:max-h-none`}>
            <table className={`${table.table} min-w-0! [&_:is(td,th)]:px-2 [&_th]:sticky [&_th]:top-0 [&_th]:z-1 [&_th]:bg-raised`}>
              <thead>
                <tr>
                  <th className={`${table.th} hidden mid:table-cell`}>№</th>
                  <th className={`${table.th} max-sm:rounded-l-lg`}>{t("buyerAndDate")}</th>
                  <th className={`${table.th} hidden mid:table-cell`}>{s("type")}</th>
                  <th className={`${table.th} text-right`}>{s("total")}</th>
                  <th className={`${table.th} hidden text-right mid:table-cell`}>{s("status")}</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && <EmptyRow colSpan={5}>{s("empty")}</EmptyRow>}
                {list.map((x) => {
                  const number = (
                    <Link href={`${base}/sales/${x.id}`} className="rounded text-dim tabular-nums hover:text-white hover:underline">
                      №{x.number}
                    </Link>
                  );
                  const type = (
                    <>
                      <Badge tone={x.type === "installment" ? "violet" : "gray"}>{s(`types.${x.type}`)}</Badge>
                      {x.method && x.method !== "cash" && <span className="mid:ml-1.5 text-xs text-dim">{c(`methods.${x.method}`)}</span>}
                    </>
                  );
                  const status = (
                    <Badge tone={SALE_TONE[x.status]} dot>
                      {s(`statuses.${x.status}`)}
                    </Badge>
                  );
                  return (
                    <tr key={x.id} className={table.row}>
                      <td className={`${table.td} hidden mid:table-cell`}>{number}</td>
                      <td className={table.td}>
                        <span className="flex items-center gap-3">
                          <span className="max-sm:hidden">
                            <Avatar name={buyer(x.customerName)} size="sm" look="bg-brand-500/20 text-brand-200" />
                          </span>
                          <span className="min-w-0">
                            <span className="block font-medium">{buyer(x.customerName)}</span>
                            <span className="block text-xs whitespace-nowrap text-dim tabular-nums">
                              <span className="mid:hidden">{number} · </span>
                              {formatDateTime(x.createdAt)}
                            </span>
                            <span className="mt-1.5 flex flex-wrap items-center gap-1.5 mid:hidden">
                              {type}
                              {status}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className={`${table.td} hidden mid:table-cell`}>{type}</td>
                      <td className={`${table.td} text-right`}>
                        <Uzs value={x.total} strong />
                      </td>
                      <td className={`${table.td} hidden text-right mid:table-cell`}>{status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Limited rows={list.length} />
        </Card>
        {r.topProducts.length > 0 && (
          <Card>
            <CardHeader title={t("topProducts")} action={<span className="pt-1 text-xs whitespace-nowrap text-dim">{t("positions", { count: r.positions })}</span>} />
            <ol className="space-y-2">
              {r.topProducts.map((p, i) => (
                <li key={`${p.name}-${p.variant}`} className="rounded-xl border border-line bg-canvas p-3.5">
                  <span className="flex items-start justify-between gap-3">
                    <span className="flex min-w-0 items-start gap-2.5 text-sm font-medium">
                      <span aria-hidden className={`-mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs tabular-nums ${i === 0 ? "bg-brand-500/30 text-brand-200" : "bg-white/[0.06] text-dim"}`}>
                        {i + 1}
                      </span>
                      <span className="min-w-0 break-words">
                        {p.name} {p.variant}
                      </span>
                    </span>
                    <span className="text-sm">
                      <Uzs value={p.revenue} strong />
                    </span>
                  </span>
                  <span className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                    <span className="text-dim">
                      {t("pieces", { count: p.qty })} · {t("margin")}: <Uzs value={p.margin} />
                    </span>
                    <span className="text-up tabular-nums">{t("share", { percent: share(p.revenue, r.revenue) })}</span>
                  </span>
                  {/* Against the first one, so that a long tail can still be compared. */}
                  <Meter value={p.revenue} whole={r.topProducts[0].revenue} />
                </li>
              ))}
            </ol>
          </Card>
        )}
      </Split>
    </>
  );
}
