import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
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
  const member = members.find((m) => m.membershipId === id && m.canManage);
  if (!member) notFound();
  const roleOptions = roles
    .filter((r) => hasAll(actor.permissions, r.permissions))
    .map((r) => ({ value: r.id, label: r.isSystem ? app(`roles.${r.key}`) : r.name }));
  const branchOptions = branchList.map((b) => ({ value: b.id, label: b.name }));
  const active = member.status === "active";

  return (
    <section className="space-y-6">
      <Link href={`/app/${slug}/settings/staff`} className="text-sm text-brand-700 underline">
        ← {t("title")}
      </Link>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{member.name}</h1>
        <p className="text-stone-600">{member.phone ? formatPhone(member.phone) : t("ownerLogin")}</p>
      </div>

      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-4 font-medium">{t("access")}</h2>
        <Form action={updateStaffAccessAction.bind(null, slug, member.membershipId)}>
          <Checkboxes name="roleIds" legend={t("roles")} options={roleOptions} defaults={member.roles.map((r) => r.id)} />
          <Checkboxes name="branchIds" legend={t("branches")} options={branchOptions} defaults={member.branchIds} hint={t(actor.branchIds.length ? "branchesHintScoped" : "branchesHint")} />
          <div className="max-w-xs">
            <Submit>{common("save")}</Submit>
          </div>
        </Form>
      </div>

      {member.phone && (
        <div className="max-w-md rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="mb-1 font-medium">{t("resetTitle")}</h2>
          <p className="mb-4 text-sm text-stone-600">{t("resetLead")}</p>
          <Form action={resetStaffPasswordAction.bind(null, slug, member.membershipId)}>
            <Field name="password" label={t("tempPassword")} type="password" autoComplete="new-password" hint={t("tempPasswordHint")} />
            <Submit>{t("resetSubmit")}</Submit>
          </Form>
        </div>
      )}

      <div className="max-w-md rounded-xl border border-stone-200 bg-white p-5">
        <Form action={setStaffActiveAction.bind(null, slug, member.membershipId, !active)} className="space-y-2">
          <p className="text-sm text-stone-600">{active ? t("deactivateLead") : t("activateLead")}</p>
          <Submit compact>{active ? common("deactivate") : common("activate")}</Submit>
        </Form>
      </div>
    </section>
  );
}
