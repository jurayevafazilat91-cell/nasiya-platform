import { Building2, PackagePlus, ShoppingCart, UserPlus, UserRound, Wallet } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { BarChart, BubbleChart } from "@/components/charts";
import { MoneyBars, Uzs } from "@/components/data";
import { Stagger, StaggerItem } from "@/components/motion";
import { DateChip, HeroButton, PageHero } from "@/components/page-hero";
import { StaffTable } from "@/components/staff-table";
import { ActionTile, Card, CardHeader, InfoTile, KpiCard } from "@/components/ui";
import { greetingKey, roleShares } from "@/lib/dashboard";
import { formatDate } from "@/lib/dates";
import type { Permission } from "@/server/authz/permissions";
import { isSystemRole } from "@/server/authz/permissions";
import { requireMember } from "@/server/auth/session";
import { listBranches } from "@/server/services/branches";
import { dashboard } from "@/server/services/reports";
import { listRoles } from "@/server/services/roles";
import { listStaff } from "@/server/services/staff";
import type { Membership } from "@/server/services/tenancy";

// Store overview in the reference's dashboard layout, filled with real data only (owner decision,
// 2026-12-21): shortcuts by permission, the business figures with report.full (PRD B-1) and the
// team with staff.manage.
export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const [t, app, staffT, format] = await Promise.all([getTranslations("overview"), getTranslations("app"), getTranslations("staff"), getFormatter()]);
  const base = `/app/${slug}`;
  const now = new Date();
  const can = (p: Permission) => member.permissions.has(p);
  const canStaff = can("staff.manage");
  const canSettings = can("store.settings");

  const quick = [
    can("sale.create") && { href: `${base}/pos`, label: t("quick.sale"), icon: <ShoppingCart aria-hidden className="size-5" /> },
    can("payment.record") && { href: `${base}/agreements?view=overdue`, label: t("quick.payment"), icon: <Wallet aria-hidden className="size-5" /> },
    can("customer.create") && { href: `${base}/customers#add`, label: t("quick.customer"), icon: <UserRound aria-hidden className="size-5" /> },
    can("inventory.receive") && { href: `${base}/inventory#receive`, label: t("quick.receive"), icon: <PackagePlus aria-hidden className="size-5" /> },
  ].filter((x) => x !== false);

  const hero = (
    <PageHero
      title={t(`greeting.${greetingKey(now)}`, { name: member.user.name.trim().split(/\s+/)[0] })}
      actions={
        <>
          <DateChip>{format.dateTime(now, { dateStyle: "long", timeZone: "Asia/Tashkent" })}</DateChip>
          {can("sale.create") ? <HeroButton href={`${base}/pos`}>{t("quick.sale")}</HeroButton> : canStaff && <HeroButton href={`${base}/settings/staff#add`}>{t("addStaff")}</HeroButton>}
        </>
      }
    />
  );

  const tiles = quick.length > 0 && (
    <Stagger className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
      {quick.map((q, i) => (
        <StaggerItem key={q.href}>
          <ActionTile href={q.href} label={q.label} tone={i === 0 ? "green" : "dark"} icon={q.icon} />
        </StaggerItem>
      ))}
    </Stagger>
  );

  const business = can("report.full") ? <Business member={member} slug={slug} /> : null;

  if (!canStaff) {
    return (
      <>
        {hero}
        {tiles}
        {business ?? (
          <Card className="mt-4">
            <CardHeader title={t("storeInfo")} subtitle={t("storeInfoLead")} />
            <dl className="grid gap-3 sm:grid-cols-3">
              <InfoTile label={app("store")}>{member.tenant.name}</InfoTile>
              <InfoTile label={app("address")}>
                <span className="font-mono">/app/{member.tenant.slug}</span>
              </InfoTile>
              <InfoTile label={app("yourRoles")}>{member.roles.map((role) => (isSystemRole(role) ? app(`roles.${role}`) : role)).join(", ")}</InfoTile>
            </dl>
          </Card>
        )}
      </>
    );
  }

  const [staff, roles, branchList] = await Promise.all([listStaff(member), listRoles(member), listBranches(member)]);
  const active = staff.filter((m) => m.status === "active");
  const activeBranches = branchList.filter((b) => b.isActive);
  // Members without a branch list may work in every branch; they get their own bar.
  const bars = [
    { label: staffT("allBranches"), value: active.filter((m) => m.branchIds.length === 0).length },
    ...activeBranches.map((b) => ({ label: b.name, value: active.filter((m) => m.branchIds.includes(b.id)).length })),
  ].slice(0, 6);
  const shares = roleShares(roles.map((r) => ({ label: r.isSystem ? app(`roles.${r.key}`) : r.name, members: r.members })));

  return (
    <>
      {hero}
      {tiles}
      {business}
      <Stagger className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8 xl:col-span-9">
          <div className="grid gap-4 xl:grid-cols-[2fr_3fr]">
            <div className={`grid gap-4 ${canSettings ? "grid-cols-2" : ""}`}>
              <StaggerItem>
                <ActionTile href={`${base}/settings/staff#add`} label={t("newStaff")} tone="green" icon={<UserPlus aria-hidden className="size-5" />} />
              </StaggerItem>
              {canSettings && (
                <StaggerItem>
                  <ActionTile href={`${base}/settings/branches#add`} label={t("newBranch")} tone="dark" icon={<Building2 aria-hidden className="size-5" />} />
                </StaggerItem>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <StaggerItem>
                <KpiCard title={t("kpiStaff")} caption={t("kpiStaffCaption", { total: staff.length, inactive: staff.length - active.length })} value={active.length} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard title={t("kpiBranches")} caption={t("kpiBranchesCaption", { total: branchList.length })} value={activeBranches.length} />
              </StaggerItem>
              <StaggerItem>
                <KpiCard title={t("kpiRoles")} caption={t("kpiRolesCaption", { custom: roles.filter((r) => !r.isSystem).length })} value={roles.length} />
              </StaggerItem>
            </div>
          </div>
          <StaggerItem>
            <Card>
              <CardHeader
                title={t("staffTable")}
                subtitle={t("staffTableLead")}
                action={
                  <Link href={`${base}/settings/staff`} className="pressable rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-muted">
                    {t("viewAll")}
                  </Link>
                }
              />
              <StaffTable slug={slug} members={staff.slice(0, 5)} actorId={member.user.id} />
            </Card>
          </StaggerItem>
        </div>
        <div className="space-y-4 lg:col-span-4 xl:col-span-3">
          <StaggerItem>
            <Card>
              <CardHeader title={t("byBranch")} subtitle={t("byBranchLead")} />
              <BarChart bars={bars} summary={bars.map((b) => `${b.label}: ${b.value}`).join(", ")} />
            </Card>
          </StaggerItem>
          <StaggerItem>
            <Card>
              <CardHeader title={t("rolesChart")} subtitle={t("rolesChartLead")} />
              {shares.length ? <BubbleChart items={shares} summary={shares.map((s) => `${s.label}: ${s.percent}%`).join(", ")} /> : <p className="py-8 text-center text-sm text-slate-500">{t("noRoles")}</p>}
            </Card>
          </StaggerItem>
        </div>
      </Stagger>
    </>
  );
}

function MoneyTile({ title, caption, value, href, alert = false }: { title: string; caption: string; value: bigint; href: string; alert?: boolean }) {
  return (
    <Link href={href} className="group block h-full">
      <Card className="flex h-full min-h-32 flex-col justify-between gap-4 transition-shadow duration-300 group-hover:shadow-lift">
        <div>
          <h2 className="text-[15px] font-bold leading-snug">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{caption}</p>
        </div>
        <p className={`text-2xl font-extrabold tracking-tight ${alert && value > 0n ? "text-rose-600" : ""}`}>
          <Uzs value={value} />
        </p>
      </Card>
    </Link>
  );
}

// PRD B-1: today, the last seven days, debt with its age, and what needs attention.
async function Business({ member, slug }: { member: Membership; slug: string }) {
  const [t, d] = await Promise.all([getTranslations("overview"), dashboard(member)]);
  const base = `/app/${slug}`;
  const today = `from=${d.today}&to=${d.today}`;
  return (
    <Stagger className="mt-4 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <MoneyTile title={t("salesToday")} caption={t("salesTodayCaption", { count: d.salesCount })} value={d.salesTotal} href={`${base}/sales?${today}`} />
        </StaggerItem>
        <StaggerItem>
          <MoneyTile title={t("collectedToday")} caption={t("collectedTodayCaption")} value={d.collected} href={`${base}/payments?${today}`} />
        </StaggerItem>
        <StaggerItem>
          <MoneyTile title={t("dueToday")} caption={t("dueTodayCaption")} value={d.dueToday} href={`${base}/agreements?view=active`} />
        </StaggerItem>
        <StaggerItem>
          <MoneyTile title={t("overdue")} caption={t("overdueCaption", { count: d.overdueAgreements })} value={d.overdue} href={`${base}/agreements?view=overdue`} alert />
        </StaggerItem>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <StaggerItem className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader title={t("week")} subtitle={t("weekLead")} />
            <MoneyBars items={d.week.map((w) => ({ label: formatDate(w.day), value: w.total }))} />
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full">
            <CardHeader title={t("debt")} subtitle={t("debtLead", { count: d.activeAgreements })} />
            <p className="mb-4 text-2xl font-extrabold">
              <Uzs value={d.receivable} />
            </p>
            <MoneyBars
              items={[
                { label: t("aging.d1_7"), value: d.aging.d1_7 },
                { label: t("aging.d8_30"), value: d.aging.d8_30 },
                { label: t("aging.d31"), value: d.aging.d31 },
              ]}
            />
            <ul className="mt-4 space-y-1 text-sm">
              {d.pendingAgreements > 0 && (
                <li>
                  <Link href={`${base}/agreements?view=pending`} className="font-semibold text-amber-700 hover:underline">
                    {t("pendingAgreements", { count: d.pendingAgreements })}
                  </Link>
                </li>
              )}
              {d.lowStock > 0 && (
                <li>
                  <Link href={`${base}/reports?tab=inventory`} className="font-semibold text-rose-700 hover:underline">
                    {t("lowStock", { count: d.lowStock })}
                  </Link>
                </li>
              )}
            </ul>
          </Card>
        </StaggerItem>
      </div>
    </Stagger>
  );
}
