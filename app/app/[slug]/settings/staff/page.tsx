import { getTranslations } from "next-intl/server";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
import { Stagger, StaggerItem } from "@/components/motion";
import { HeroButton, PageHero } from "@/components/page-hero";
import { StaffTable } from "@/components/staff-table";
import { FilterChips } from "@/components/store-nav";
import { Card, CardHeader, DOTS } from "@/components/ui";
import { requirePermission } from "@/server/auth/session";
import { hasAll } from "@/server/authz/permissions";
import { listBranches } from "@/server/services/branches";
import { listRoles } from "@/server/services/roles";
import { listStaff } from "@/server/services/staff";
import { createStaffAction } from "../actions";

export default async function StaffPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const [{ slug }, { status }] = await Promise.all([params, searchParams]);
  const actor = await requirePermission(slug, "staff.manage");
  const [members, roles, branchList, t, app, common] = await Promise.all([
    listStaff(actor),
    listRoles(actor),
    listBranches(actor),
    getTranslations("staff"),
    getTranslations("app"),
    getTranslations("common"),
  ]);
  const roleLabel = (r: { isSystem: boolean; key: string; name: string }) => (r.isSystem ? app(`roles.${r.key}`) : r.name);
  // Only what the actor may hand out (D-019); the service checks it again.
  const roleOptions = roles.filter((r) => hasAll(actor.permissions, r.permissions)).map((r) => ({ value: r.id, label: roleLabel(r) }));
  const branchOptions = branchList.map((b) => ({ value: b.id, label: b.name }));
  const branchName = (id: string) => branchList.find((b) => b.id === id)?.name ?? "—";

  const filter = status === "active" || status === "inactive" ? status : undefined;
  // listStaff leaves out removed members, so "inactive" means suspended.
  const activeMembers = members.filter((m) => m.status === "active");
  const inactiveMembers = members.filter((m) => m.status !== "active");
  const shown = filter === "active" ? activeMembers : filter === "inactive" ? inactiveMembers : members;
  const path = `/app/${slug}/settings/staff`;
  const chips = [
    { href: path, label: common("all"), count: members.length, active: !filter },
    { href: `${path}?status=active`, label: common("active"), count: activeMembers.length, dot: DOTS.green, active: filter === "active" },
    { href: `${path}?status=inactive`, label: common("inactive"), count: inactiveMembers.length, dot: DOTS.gray, active: filter === "inactive" },
  ];

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} actions={<HeroButton href="#add">{t("add")}</HeroButton>}>
        <FilterChips label={t("filters")} items={chips} />
      </PageHero>
      <Stagger className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <StaggerItem>
          <Card>
            <CardHeader title={t("list")} subtitle={t("listLead")} />
            {members.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">{t("empty")}</p>
            ) : shown.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">{t("noMatches")}</p>
            ) : (
              <StaffTable slug={slug} members={shown} actorId={actor.userId} branchName={branchName} />
            )}
          </Card>
        </StaggerItem>
        <StaggerItem id="add" className="scroll-mt-4">
          <Card>
            <CardHeader title={t("add")} subtitle={t("addLead", { slug })} />
            <Form action={createStaffAction.bind(null, slug)}>
              <Field name="name" label={t("name")} autoComplete="off" />
              <Field name="phone" label={t("phone")} type="tel" autoComplete="off" hint={t("phoneHint")} />
              <Field name="password" label={t("tempPassword")} type="password" autoComplete="new-password" hint={t("tempPasswordHint")} />
              <Checkboxes name="roleIds" legend={t("roles")} options={roleOptions} />
              <Checkboxes name="branchIds" legend={t("branches")} options={branchOptions} hint={t(actor.branchIds.length ? "branchesHintScoped" : "branchesHint")} />
              <Submit>{t("create")}</Submit>
            </Form>
          </Card>
        </StaggerItem>
      </Stagger>
    </>
  );
}
