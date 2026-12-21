import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AGREEMENT_TONE, EmptyRow, SearchForm, Uzs } from "@/components/data";
import { PageHero } from "@/components/page-hero";
import { FilterChips } from "@/components/store-nav";
import { Badge, Card, table } from "@/components/ui";
import { businessDate, formatDate } from "@/lib/dates";
import { requireAny } from "@/server/auth/session";
import { AGREEMENT_READERS, type AgreementView, listAgreements } from "@/server/services/agreements";

const VIEWS = ["all", "overdue", "pending", "active", "completed", "disputed", "cancelled"] as const;

export default async function AgreementsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; view?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const member = await requireAny(slug, ...AGREEMENT_READERS);
  const view = (VIEWS as readonly string[]).includes(sp.view ?? "") ? (sp.view as AgreementView | "all") : "all";
  const [t, c, list, all] = await Promise.all([getTranslations("agreements"), getTranslations("common"), listAgreements(member, { q: sp.q, view }), listAgreements(member, { q: sp.q })]);
  const base = `/app/${slug}`;
  const href = (v: string) => `${base}/agreements?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), view: v })}`;

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")}>
        <div className="space-y-4">
          <SearchForm label={t("search")} placeholder={t("searchPlaceholder")} q={sp.q} submit={c("find")}>
            <input type="hidden" name="view" value={view} />
          </SearchForm>
          <FilterChips
            label={t("filter")}
            items={VIEWS.map((v) => ({ href: href(v), label: v === "all" ? c("all") : t(`views.${v}`), count: v === "all" ? all.length : all.filter((a) => a.view === v).length, active: view === v }))}
          />
        </div>
      </PageHero>
      <Card className="mt-4">
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>№</th>
                <th className={table.th}>{t("customer")}</th>
                <th className={table.th}>{t("branch")}</th>
                <th className={`${table.th} text-right`}>{t("total")}</th>
                <th className={`${table.th} text-right`}>{t("remaining")}</th>
                <th className={`${table.th} text-right`}>{t("overdue")}</th>
                <th className={table.th}>{t("nextDue")}</th>
                <th className={table.th}>{t("status")}</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && <EmptyRow colSpan={8}>{t("empty")}</EmptyRow>}
              {list.map((a) => (
                <tr key={a.id} className={table.row}>
                  <td className={table.td}>
                    <Link href={`${base}/agreements/${a.id}`} className="font-bold hover:underline">
                      №{a.number}
                    </Link>
                    <span className="block text-xs text-slate-500">{formatDate(businessDate(a.createdAt))}</span>
                  </td>
                  <td className={table.td}>
                    <Link href={`${base}/customers/${a.customerId}`} className="hover:underline">
                      {a.customerName}
                    </Link>
                  </td>
                  <td className={table.td}>{a.branchName}</td>
                  <td className={`${table.td} text-right`}>
                    <Uzs value={a.total} />
                  </td>
                  <td className={`${table.td} text-right`}>
                    <Uzs value={a.total - a.paid} strong />
                  </td>
                  <td className={`${table.td} text-right ${a.overdue > 0n ? "text-rose-600" : ""}`}>{a.overdue > 0n ? <Uzs value={a.overdue} /> : "—"}</td>
                  <td className={`${table.td} whitespace-nowrap`}>{a.nextDue ? formatDate(a.nextDue) : "—"}</td>
                  <td className={table.td}>
                    <Badge tone={AGREEMENT_TONE[a.view]} dot>
                      {t(`views.${a.view}`)}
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
