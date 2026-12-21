import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DateRangeForm, EmptyRow, SALE_TONE, Uzs } from "@/components/data";
import { HeroButton, PageHero } from "@/components/page-hero";
import { Badge, Card, table } from "@/components/ui";
import { businessDate, formatDateTime } from "@/lib/dates";
import { sum } from "@/lib/money";
import { dateRange } from "@/lib/validation";
import { requireAny } from "@/server/auth/session";
import { listSales, SALE_READERS } from "@/server/services/sales";

export default async function SalesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const member = await requireAny(slug, ...SALE_READERS);
  const { from, to } = dateRange(sp, businessDate());
  const [t, c, list] = await Promise.all([getTranslations("sales"), getTranslations("common"), listSales(member, { from, to })]);
  const base = `/app/${slug}`;
  const counted = list.filter((s) => s.status !== "cancelled");

  return (
    <>
      <PageHero title={t("title")} lead={t("lead", { count: counted.length })} actions={member.permissions.has("sale.create") && <HeroButton href={`${base}/pos`}>{t("new")}</HeroButton>}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <DateRangeForm from={from} to={to} labels={{ from: c("from"), to: c("to"), apply: c("apply") }} />
          <p className="text-2xl font-bold text-white">
            <Uzs value={sum(counted.map((s) => s.total))} />
          </p>
        </div>
      </PageHero>
      <Card className="mt-4">
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>№</th>
                <th className={table.th}>{t("date")}</th>
                <th className={table.th}>{t("type")}</th>
                <th className={table.th}>{t("customer")}</th>
                <th className={table.th}>{t("seller")}</th>
                <th className={`${table.th} text-right`}>{t("total")}</th>
                <th className={table.th}>{t("status")}</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && <EmptyRow colSpan={7}>{t("empty")}</EmptyRow>}
              {list.map((s) => (
                <tr key={s.id} className={table.row}>
                  <td className={table.td}>
                    <Link href={`${base}/sales/${s.id}`} className="font-bold hover:underline">
                      №{s.number}
                    </Link>
                  </td>
                  <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(s.createdAt)}</td>
                  <td className={table.td}>
                    {t(`types.${s.type}`)}
                    {s.method && <span className="block text-xs text-slate-500">{c(`methods.${s.method}`)}</span>}
                  </td>
                  <td className={table.td}>{s.customerName ?? "—"}</td>
                  <td className={table.td}>{s.sellerName}</td>
                  <td className={`${table.td} text-right`}>
                    <Uzs value={s.total} strong />
                  </td>
                  <td className={table.td}>
                    <Badge tone={SALE_TONE[s.status]} dot>
                      {t(`statuses.${s.status}`)}
                    </Badge>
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
