import { ArrowDownLeft, ArrowUpRight, Banknote, ChartNoAxesColumn, FileText, HandCoins, Settings, ShoppingCart, Smartphone, UserPlus, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Bars } from "@/components/charts";
import { MoneyBars, Uzs } from "@/components/data";
import { Stagger, StaggerItem } from "@/components/motion";
import { HeroButton, PageHero } from "@/components/page-hero";
import { StaffTable } from "@/components/staff-table";
import { ActionTile, Card, CardHeader } from "@/components/ui";
import { dayChange, greetingKey } from "@/lib/dashboard";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { requireMember } from "@/server/auth/session";
import { listBranches } from "@/server/services/branches";
import { listPayments } from "@/server/services/payments";
import { dashboard } from "@/server/services/reports";
import { listSales } from "@/server/services/sales";
import { listStaff } from "@/server/services/staff";

// Store overview laid out as the shot's dashboard, filled with real data only: three figures, the
// debt card and shortcuts, a week of sales next to the latest operations, then the team.
export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const [t, staffT, format, d, staff, branchList] = await Promise.all([
    getTranslations("overview"),
    getTranslations("staff"),
    getFormatter(),
    dashboard(member),
    listStaff(member),
    listBranches(member),
  ]);
  const week = { from: d.week[0].day, to: d.today };
  const [sales, payments] = await Promise.all([listSales(member, week), listPayments(member, week)]);

  const base = `/app/${slug}`;
  const now = new Date();
  const today = `from=${d.today}&to=${d.today}`;
  const change = dayChange(d.week.at(-2)!.total, d.salesTotal);
  const recent = [
    ...sales.map((s) => ({ href: `${base}/sales/${s.id}`, title: s.customerName ?? t("walkIn"), kind: t("sale", { number: s.number }), at: s.createdAt, amount: s.total, icon: <ShoppingCart aria-hidden className="size-4" /> })),
    ...payments.map((p) => ({ href: `${base}/payments/${p.id}`, title: p.customerName, kind: t("payment", { number: p.number }), at: p.receivedAt, amount: p.amount, icon: <Banknote aria-hidden className="size-4" /> })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 5);

  const active = staff.filter((m) => m.status === "active");
  // Members without a branch list may work in every branch; they get their own bar.
  const branchBars = [
    { label: staffT("allBranches"), value: active.filter((m) => m.branchIds.length === 0).length },
    ...branchList.filter((b) => b.isActive).map((b) => ({ label: b.name, value: active.filter((m) => m.branchIds.includes(b.id)).length })),
  ].slice(0, 6);

  return (
    <>
      <PageHero
        title={t(`greeting.${greetingKey(now)}`, { name: member.user.name.trim().split(/\s+/)[0] })}
        lead={format.dateTime(now, { dateStyle: "full", timeZone: "Asia/Tashkent" })}
        actions={<HeroButton href={`${base}/pos`}>{t("quick.sale")}</HeroButton>}
      />
      <Stagger className="grid grid-cols-1 gap-3 xl:grid-cols-6">
        <StaggerItem className="xl:col-span-2">
          <Figure title={t("salesToday")} caption={t("salesTodayCaption", { count: d.salesCount })} value={d.salesTotal} href={`${base}/sales?${today}`}>
            {change !== null && (
              <Trend up={change >= 0} title={t("vsYesterday")}>
                {Math.abs(change)}%
              </Trend>
            )}
          </Figure>
        </StaggerItem>
        <StaggerItem className="xl:col-span-2">
          <Figure title={t("collectedToday")} caption={t("collectedTodayCaption")} value={d.collected} href={`${base}/payments?${today}`} />
        </StaggerItem>
        <StaggerItem className="xl:col-span-2">
          <Figure title={t("overdue")} caption={t("overdueLead")} value={d.overdue} href={`${base}/agreements?view=overdue`}>
            {d.overdueAgreements > 0 && <Trend up={false}>{t("overdueCaption", { count: d.overdueAgreements })}</Trend>}
          </Figure>
        </StaggerItem>

        <StaggerItem className="xl:col-span-2">
          <Card className="relative flex h-full min-h-60 flex-col justify-between gap-6 overflow-hidden">
            <span aria-hidden className="glow -right-24 -bottom-28 size-80" />
            <div className="relative flex items-start justify-between gap-3">
              <h2 className="text-[17px] font-normal text-dim">{t("debt")}</h2>
              <span className="text-xs text-soft">{t("debtLead", { count: d.activeAgreements })}</span>
            </div>
            <p className="relative text-[32px] leading-none">
              <Uzs value={d.receivable} />
            </p>
            <div className="relative flex flex-wrap gap-2">
              <Link href={`${base}/agreements?view=active`} className="btn">
                <HandCoins aria-hidden className="size-4" />
                {t("quick.payment")}
              </Link>
              <Link href={`${base}/agreements`} className="btn">
                <FileText aria-hidden className="size-4" />
                {t("quick.agreements")}
              </Link>
            </div>
          </Card>
        </StaggerItem>
        <StaggerItem className="xl:col-span-4">
          <Card className="grid grid-cols-1 h-full gap-6 p-3! md:grid-cols-2">
            <Link href={`${base}/agreements?view=active`} className="press card-inner relative flex min-h-48 flex-col justify-between overflow-hidden p-5 [--press:0.98] hover:brightness-125">
              <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" fill="none" stroke="#fff" strokeOpacity=".12">
                <path vectorEffect="non-scaling-stroke" d="M47 0C58 22 72 47 100 54" />
              </svg>
              <span className="relative text-[17px] text-dim">{t("dueToday")}</span>
              <span className="relative">
                <span className="block text-xs text-dim">{t("dueTodayCaption")}</span>
                <span className="mt-1.5 block text-[26px] leading-none">
                  <Uzs value={d.dueToday} />
                </span>
                {d.pendingAgreements > 0 && <span className="mt-3 block text-xs text-warn">{t("pendingAgreements", { count: d.pendingAgreements })}</span>}
              </span>
            </Link>
            <div className="px-2 py-2">
              <h2 className="mb-4 text-[17px] font-normal text-dim">{t("actions")}</h2>
              <div className="grid grid-cols-4 gap-x-2 gap-y-4">
                <ActionTile href={`${base}/pos`} label={t("quick.sale")} icon={<ShoppingCart aria-hidden />} />
                <ActionTile href={`${base}/agreements?view=overdue`} label={t("quick.overdue")} icon={<HandCoins aria-hidden />} />
                <ActionTile href={`${base}/customers#add`} label={t("quick.customer")} icon={<Users aria-hidden />} />
                <ActionTile href={`${base}/products#add`} label={t("quick.product")} icon={<Smartphone aria-hidden />} />
                <ActionTile href={`${base}/cash`} label={t("quick.cash")} icon={<Wallet aria-hidden />} />
                <ActionTile href={`${base}/reports`} label={t("quick.reports")} icon={<ChartNoAxesColumn aria-hidden />} />
                <ActionTile href={`${base}/settings/staff#add`} label={t("addStaff")} icon={<UserPlus aria-hidden />} />
                <ActionTile href={`${base}/settings`} label={t("quick.settings")} icon={<Settings aria-hidden />} />
              </div>
            </div>
          </Card>
        </StaggerItem>

        <StaggerItem className="xl:col-span-4">
          <Card className="relative h-full overflow-hidden">
            <span aria-hidden className="absolute inset-0 bg-[radial-gradient(40%_70%_at_45%_0,#2a2340,transparent)]" />
            <div className="relative">
            <CardHeader title={t("week")} subtitle={t("weekLead")} />
            <Bars
              tag={t("best")}
              bars={d.week.map((w) => ({
                label: formatDate(w.day).slice(0, 5),
                value: Number(w.total),
                tip: (
                  <>
                    <span className="block text-dim">{formatDate(w.day)}</span>
                    <span className="mt-1 block text-white tabular-nums">{formatUzs(w.total)} UZS</span>
                  </>
                ),
              }))}
              summary={d.week.map((w) => `${formatDate(w.day)}: ${formatUzs(w.total)} UZS`).join(", ")}
            />
            </div>
          </Card>
        </StaggerItem>
        <StaggerItem className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader title={t("recent")} subtitle={t("recentLead")} />
            {recent.length === 0 && <p className="py-8 text-center text-sm text-dim">{t("recentEmpty")}</p>}
            <ul className="space-y-1">
              {recent.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-inset active:bg-inset">
                    <span className="card-inner grid size-9 shrink-0 place-items-center rounded-full!">{r.icon}</span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-sm">{r.title}</span>
                      <span className="block truncate text-[11px] text-dim">
                        {r.kind} · {formatDateTime(r.at)}
                      </span>
                    </span>
                    <span className="text-sm">
                      <Uzs value={r.amount} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </StaggerItem>

        <StaggerItem className="xl:col-span-4">
          <Card className="h-full">
            <CardHeader
              title={t("staffTable")}
              subtitle={t("kpiStaffCaption", { total: staff.length, inactive: staff.length - active.length })}
              action={
                <Link href={`${base}/settings/staff`} className="btn py-1.5 text-xs">
                  {t("viewAll")}
                </Link>
              }
            />
            <StaffTable slug={slug} members={staff.slice(0, 5)} actorId={member.user.id} />
          </Card>
        </StaggerItem>
        <StaggerItem className="space-y-3 xl:col-span-2">
          <Card>
            <CardHeader title={t("agingTitle")} subtitle={t("agingLead")} />
            <MoneyBars
              items={[
                { label: t("aging.d1_7"), value: d.aging.d1_7 },
                { label: t("aging.d8_30"), value: d.aging.d8_30 },
                { label: t("aging.d31"), value: d.aging.d31 },
              ]}
            />
          </Card>
          <Card>
            <CardHeader title={t("byBranch")} subtitle={t("byBranchLead")} />
            <Bars className="h-40" bars={branchBars} summary={branchBars.map((b) => `${b.label}: ${b.value}`).join(", ")} />
          </Card>
        </StaggerItem>
      </Stagger>
    </>
  );
}

// One of the three figures on top; the whole card opens the list behind the number.
function Figure({ title, caption, value, href, children }: { title: string; caption: string; value: bigint; href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="press card flex h-full min-h-31 flex-col justify-between gap-4 p-5 [--press:0.98] hover:brightness-125">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-[17px] text-dim">{title}</span>
        <span className="text-right text-xs text-faint">{caption}</span>
      </span>
      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-[28px] leading-none">
          <Uzs value={value} />
        </span>
        {children}
      </span>
    </Link>
  );
}

function Trend({ up, title, children }: { up: boolean; title?: string; children: ReactNode }) {
  const Icon = up ? ArrowUpRight : ArrowDownLeft;
  return (
    <span title={title} className={`flex items-center gap-2 text-sm ${up ? "text-up" : "text-down"}`}>
      <span className={`grid size-6 place-items-center rounded-full ${up ? "bg-[#10301f]" : "bg-[#38190f]"}`}>
        <Icon aria-hidden className="size-3.5" />
      </span>
      {title && <span className="sr-only">{title}:</span>}
      {children}
    </span>
  );
}
