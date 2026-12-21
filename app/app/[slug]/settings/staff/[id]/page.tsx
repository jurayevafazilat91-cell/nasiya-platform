import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
import { Stagger, StaggerItem } from "@/components/motion";
import { PageHero, StepLinks } from "@/components/page-hero";
import { Avatar, Badge, Card, CardHeader, InfoTile } from "@/components/ui";
import { formatPhone } from "@/lib/validation";
import { requirePermission } from "@/server/auth/session";
import { hasAll } from "@/server/authz/permissions";
import { listBranches } from "@/server/services/branches";
import { listRoles } from "@/server/services/roles";
import { listStaff } from "@/server/services/staff";
import { resetStaffPasswordAction, setStaffActiveAction, updateStaffAccessAction } from "../../actions";

export default async function StaffMemberPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const actor = await requirePermission(slug, "staff.manage");
  const [members, roles, branchList, t, app, common] = await Promise.all([
    listStaff(actor),
    listRoles(actor),
    listBranches(actor),
    getTranslations("staff"),
    getTranslations("app"),
    getTranslations("common"),
  ]);
  // Members the actor may not manage (owners, other branches, themself) look like missing pages.
  const manageable = members.filter((m) => m.canManage);
  const index = manageable.findIndex((m) => m.membershipId === id);
  const member = manageable[index];
  if (!member) notFound();
  const path = `/app/${slug}/settings/staff`;
  const neighbour = (i: number) => (manageable[i] ? `${path}/${manageable[i].membershipId}` : undefined);
  const roleOptions = roles
    .filter((r) => hasAll(actor.permissions, r.permissions))
    .map((r) => ({ value: r.id, label: r.isSystem ? app(`roles.${r.key}`) : r.name }));
  const branchOptions = branchList.map((b) => ({ value: b.id, label: b.name }));
  const active = member.status === "active";
  const phone = member.phone ? formatPhone(member.phone) : t("ownerLogin");

  return (
    <>
      <PageHero
        title={member.name}
        breadcrumb={[{ href: path, label: t("title") }]}
        badge={
          <Badge tone={active ? "green" : "gray"} dot>
            {active ? common("active") : common("inactive")}
          </Badge>
        }
        actions={<StepLinks prev={neighbour(index - 1)} next={neighbour(index + 1)} labels={{ prev: common("previous"), next: common("next") }} />}
      />
      <Stagger className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <StaggerItem>
          <Card>
            <CardHeader title={t("access")} />
            <Form action={updateStaffAccessAction.bind(null, slug, member.membershipId)}>
              <Checkboxes name="roleIds" legend={t("roles")} options={roleOptions} defaults={member.roles.map((r) => r.id)} />
              <Checkboxes
                name="branchIds"
                legend={t("branches")}
                options={branchOptions}
                defaults={member.branchIds}
                hint={t(actor.branchIds.length ? "branchesHintScoped" : "branchesHint")}
              />
              <div className="max-w-xs">
                <Submit>{common("save")}</Submit>
              </div>
            </Form>
          </Card>
        </StaggerItem>
        <div className="space-y-4">
          <StaggerItem>
            <Card>
              <div className="mb-5 flex items-center gap-4">
                <Avatar name={member.name} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold">{member.name}</p>
                  <p className="text-sm text-slate-500">{t("profile")}</p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-3">
                <InfoTile label={t("colPhone")}>{phone}</InfoTile>
                <InfoTile label={t("colStatus")}>{active ? common("active") : common("inactive")}</InfoTile>
                <InfoTile label={t("roles")}>{member.roles.map((r) => (r.isSystem ? app(`roles.${r.key}`) : r.name)).join(", ") || "—"}</InfoTile>
                <InfoTile label={t("branches")}>
                  {member.branchIds.length
                    ? member.branchIds.map((b) => branchList.find((x) => x.id === b)?.name ?? "—").join(", ")
                    : t("allBranches")}
                </InfoTile>
              </dl>
            </Card>
          </StaggerItem>
          {member.phone && (
            <StaggerItem>
              <Card>
                <CardHeader title={t("resetTitle")} subtitle={t("resetLead")} />
                <Form action={resetStaffPasswordAction.bind(null, slug, member.membershipId)}>
                  <Field name="password" label={t("tempPassword")} type="password" autoComplete="new-password" hint={t("tempPasswordHint")} />
                  <Submit>{t("resetSubmit")}</Submit>
                </Form>
              </Card>
            </StaggerItem>
          )}
          <StaggerItem>
            <Card>
              <Form action={setStaffActiveAction.bind(null, slug, member.membershipId, !active)} className="space-y-3">
                <p className="text-sm text-slate-600 text-pretty">{active ? t("deactivateLead") : t("activateLead")}</p>
                <Submit compact>{active ? common("deactivate") : common("activate")}</Submit>
              </Form>
            </Card>
          </StaggerItem>
        </div>
      </Stagger>
    </>
  );
}
