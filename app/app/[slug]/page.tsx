import { Building2, UserPlus } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { BarChart, BubbleChart } from "@/components/charts";
import { Stagger, StaggerItem } from "@/components/motion";
import { DateChip, HeroButton, PageHero } from "@/components/page-hero";
import { StaffTable } from "@/components/staff-table";
import { ActionTile, Card, CardHeader, InfoTile, KpiCard } from "@/components/ui";
import { greetingKey, roleShares } from "@/lib/dashboard";
import { isSystemRole } from "@/server/authz/permissions";
import { requireMember } from "@/server/auth/session";
import { listBranches } from "@/server/services/branches";
import { listRoles } from "@/server/services/roles";
import { listStaff } from "@/server/services/staff";

// Store overview in the reference's dashboard layout, filled with real data only (owner decision,
// 2026-12-21). Without staff.manage the member sees their own store info instead.
export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const [t, app, staffT, format] = await Promise.all([
    getTranslations("overview"),
    getTranslations("app"),
    getTranslations("staff"),
    getFormatter(),
  ]);
  const base = `/app/${slug}`;
  const now = new Date();
  const canStaff = member.permissions.has("staff.manage");
  const canSettings = member.permissions.has("store.settings");

  const hero = (
    <PageHero
      title={t(`greeting.${greetingKey(now)}`, { name: member.user.name.trim().split(/\s+/)[0] })}
      actions={
        <>
          <DateChip>{format.dateTime(now, { dateStyle: "long", timeZone: "Asia/Tashkent" })}</DateChip>
          {canStaff && <HeroButton href={`${base}/settings/staff#add`}>{t("addStaff")}</HeroButton>}
        </>
      }
    />
  );

  if (!canStaff) {
    return (
      <>
        {hero}
        <Stagger className="mt-4 grid gap-4 lg:grid-cols-3">
          <StaggerItem className="lg:col-span-2">
            <Card className="h-full">
              <CardHeader title={t("storeInfo")} subtitle={t("storeInfoLead")} />
              <dl className="grid gap-3 sm:grid-cols-2">
                <InfoTile label={app("store")}>{member.tenant.name}</InfoTile>
                <InfoTile label={app("address")}>
                  <span className="font-mono">/app/{member.tenant.slug}</span>
                </InfoTile>
                <InfoTile label={app("yourRoles")}>
                  {member.roles.map((role) => (isSystemRole(role) ? app(`roles.${role}`) : role)).join(", ")}
                </InfoTile>
              </dl>
            </Card>
          </StaggerItem>
          <StaggerItem>
            <Card className="h-full bg-brand-50">
              <p className="text-sm font-semibold text-brand-800 text-pretty">{app("phaseNote")}</p>
            </Card>
          </StaggerItem>
        </Stagger>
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
              {shares.length ? (
                <BubbleChart items={shares} summary={shares.map((s) => `${s.label}: ${s.percent}%`).join(", ")} />
              ) : (
                <p className="py-8 text-center text-sm text-slate-500">{t("noRoles")}</p>
              )}
            </Card>
          </StaggerItem>
        </div>
      </Stagger>
    </>
  );
}
