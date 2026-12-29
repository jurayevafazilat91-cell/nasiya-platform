import { ArrowDownLeft, ArrowUpRight, Banknote, CircleCheck, Clock3, FileText, ShoppingCart } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Bars } from "@/components/charts";
import { isVoid, RollingUzs, Uzs } from "@/components/data";
import { FirstVisit } from "@/components/first-visit";
import { Stagger, StaggerItem } from "@/components/motion";
import { HeroButton, PageHero } from "@/components/page-hero";
import { Card, CardHeader } from "@/components/ui";
import { calendarRows, capitalize, dayChange, DUE_AHEAD, DUE_BACK, DUE_VIEW_COOKIE, greetingKey, VISIT_COOKIE } from "@/lib/dashboard";
import { addDays, addMonthsClamped, formatDate, formatDateTime, formatNamed } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { formatPhone } from "@/lib/validation";
import { requireMember } from "@/server/auth/session";
import { listPayments } from "@/server/services/payments";
import { dashboard, dueCalendar } from "@/server/services/reports";
import { listSales } from "@/server/services/sales";
import { DueViews } from "./due-views";

const RECENT = 5;

// Today's work (PRD B-1): four figures, who has to pay, the week and the latest operations.
export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, jar] = await Promise.all([params, cookies()]);
  const member = await requireMember(slug);
  const [t, sale, a, locale, d, calendar] = await Promise.all([
    getTranslations("overview"),
    getTranslations("sales"),
    getTranslations("agreements"),
    getLocale(),
    dashboard(member),
    dueCalendar(member),
  ]);
  const week = { from: d.week[0].day, to: d.today, limit: RECENT };
  const [sales, payments] = await Promise.all([listSales(member, week), listPayments(member, week)]);

  const base = `/app/${slug}`;
  const now = new Date();
  const report = (tab: string) => `${base}/reports?${new URLSearchParams({ tab, from: d.today, to: d.today })}`;
  // Before the first sale "−100%" would only say that the day is young.
  const change = d.salesCount > 0 ? dayChange(d.week.at(-2)!.total, d.salesTotal) : null;
  const calm = calendarRows(calendar.agreements, addDays(calendar.today, -DUE_BACK), calendar.today).every((r) => r.main.state === "paid");
  const started = d.agreements + d.pendingAgreements.length > 0;
  const recent = [
    ...sales.map((s) => ({ href: `${base}/sales/${s.id}`, title: s.customerName ?? t("walkIn"), kind: t("sale", { number: s.number }), at: s.createdAt, amount: s.total, mark: s.status !== "completed" && sale(`statuses.${s.status}`), void: isVoid(s.status), icon: <ShoppingCart aria-hidden className="size-4" /> })),
    ...payments.map((p) => ({ href: `${base}/payments/${p.id}`, title: p.customerName, kind: t("payment", { number: p.number }), at: p.receivedAt, amount: p.amount, mark: p.reversed && a("reversed"), void: p.reversed, icon: <Banknote aria-hidden className="size-4" /> })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, RECENT);

  const pending = d.pendingAgreements.length > 0 && (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-warn/10 px-4 py-2 text-sm text-warn">
      <span className="flex items-center gap-2.5 py-1">
        <Clock3 aria-hidden className="size-4 shrink-0" />
        {t("pendingAgreements", { count: d.pendingAgreements.length })}
      </span>
      {d.pendingAgreements.map((a) => (
        <Link key={a.id} href={`${base}/agreements/${a.id}`} className="rounded py-1 underline underline-offset-4 hover:text-white">
          №{a.number} {a.customerName}
        </Link>
      ))}
    </div>
  );

  return (
    <FirstVisit first={!jar.has(VISIT_COOKIE)}>
      <PageHero
        title={t(`greeting.${greetingKey(now)}`, { name: capitalize(member.user.name.trim().split(/\s+/)[0]) })}
        lead={formatNamed(d.today, "full", locale)}
        leadBesideActions
        actions={<HeroButton href={`${base}/pos`}>{t("newSale")}</HeroButton>}
      />
      <Stagger className="grid grid-cols-2 gap-3 wide:grid-cols-12">
        <StaggerItem className="wide:col-span-3">
          <Figure title={t("salesToday")} caption={t("salesTodayCaption", { count: d.salesCount })} value={d.salesTotal} href={report("sales")}>
            {change !== null && (
              <span title={t("vsYesterday")} className={`flex items-center gap-1 ${change >= 0 ? "text-up" : "text-down"}`}>
                {change >= 0 ? <ArrowUpRight aria-hidden className="size-3.5" /> : <ArrowDownLeft aria-hidden className="size-3.5" />}
                <span className="sr-only">{t("vsYesterday")}:</span>
                {change < 0 && "−"}
                {Math.abs(change)}%
              </span>
            )}
          </Figure>
        </StaggerItem>
        <StaggerItem className="wide:col-span-3">
          <Figure title={t("collectedToday")} caption={t("collectedTodayCaption")} value={d.collected} href={report("payments")} />
        </StaggerItem>
        <StaggerItem className="wide:col-span-3">
          <Figure title={t("cashToday")} caption={t("cashTodayCaption")} value={d.cash} href={`${report("payments")}&f=cash`} />
        </StaggerItem>
        <StaggerItem className="wide:col-span-3">
          <Figure title={t("overdue")} caption={t("overdueCaption", { sum: formatUzs(d.receivable) })} value={d.overdue} href={report("debt")} alert={d.overdue > 0n} />
        </StaggerItem>

        <StaggerItem className={`col-span-2 ${calm ? "wide:col-span-12" : "wide:col-span-8"}`}>
          <Card id="due" className="flex h-full flex-col">
            {d.agreements > 0 ? (
              <DueViews
                slug={slug}
                store={member.tenant.name}
                initial={jar.get(DUE_VIEW_COOKIE)?.value === "list" ? "list" : "calendar"}
                {...calendar}
                agreements={calendar.agreements.map((i) => ({ ...i, phoneText: formatPhone(i.phone) }))}
                months={[0, 1, 2, 3].map((n) => {
                  const day = addMonthsClamped(calendar.from, n);
                  return { day, label: `${capitalize(formatNamed(day, "month", locale))} ${day.slice(0, 4)}` };
                })}
                weekdays={[0, 1, 2, 3, 4, 5, 6].map((n) => formatNamed(addDays(calendar.from, n), "short", locale))}
                empty={<Nothing icon={<CircleCheck aria-hidden className="size-6" />} tone="bg-up/10 text-up" title={t("allPaid")} />}
              >
                {pending}
              </DueViews>
            ) : (
              <>
                <CardHeader title={t("due")} />
                {pending}
                {started ? (
                  <Nothing icon={<CircleCheck aria-hidden className="size-6" />} tone="bg-up/10 text-up" title={t("allPaid")} lead={t("allPaidLead", { days: DUE_AHEAD })} />
                ) : (
                  <Nothing icon={<FileText aria-hidden className="size-6" />} tone="bg-brand-500/15 text-brand-300" title={t("noAgreements")} lead={t("noAgreementsLead")}>
                    <Link href={`${base}/products#add`} className="btn mt-2">
                      {t("addProduct")}
                    </Link>
                  </Nothing>
                )}
              </>
            )}
          </Card>
        </StaggerItem>
        <StaggerItem className={`col-span-2 grid grid-cols-1 content-start gap-3 ${calm ? "mid:grid-cols-2 wide:col-span-12" : "wide:col-span-4"}`}>
          <Card>
            <CardHeader title={t("week")} subtitle={t("weekLead")} />
            <Bars
              className="h-48"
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
          </Card>
          <Card>
            <CardHeader title={t("recent")} subtitle={t("recentLead")} />
            {recent.length === 0 && <p className="py-4 text-center text-sm text-dim">{t("recentEmpty")}</p>}
            <ul className="space-y-1">
              {recent.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-inset active:bg-inset">
                    <span className="card-inner grid size-9 shrink-0 place-items-center rounded-full!">{r.icon}</span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-sm">{r.title}</span>
                      <span className="block truncate text-[11px] text-dim">
                        {r.mark && <span className="font-medium text-warn">{r.mark} · </span>}
                        {r.kind} · {formatDateTime(r.at)}
                      </span>
                    </span>
                    <span className={`text-sm ${r.void ? "text-faint line-through" : ""}`}>
                      <Uzs value={r.amount} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </StaggerItem>
      </Stagger>
    </FirstVisit>
  );
}

// What the card says when there is nobody to list.
function Nothing({ icon, tone, title, lead, children }: { icon: ReactNode; tone: string; title: string; lead?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
      <span className={`mb-1 grid size-12 place-items-center rounded-full ${tone}`}>{icon}</span>
      <p className="font-medium">{title}</p>
      {lead && <p className="max-w-sm text-sm text-dim text-pretty">{lead}</p>}
      {children}
    </div>
  );
}

// One of the four figures; the whole card opens the list behind the number.
function Figure({ title, caption, value, href, alert = false, children }: { title: string; caption: string; value: bigint; href: string; alert?: boolean; children?: ReactNode }) {
  return (
    <Link href={href} className="press card flex h-full min-h-31 flex-col justify-between gap-3 p-4 [--press:0.98] sm:p-5 hover:brightness-125">
      <span className="text-sm text-dim sm:text-[15px]">{title}</span>
      <span className={`text-[clamp(1.0625rem,5vw,1.625rem)] leading-none ${alert ? "text-down" : ""}`}>
        <RollingUzs value={value} />
      </span>
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-dim">
        {caption}
        {children}
      </span>
    </Link>
  );
}
