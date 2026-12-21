import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
import { formatPhone } from "@/lib/validation";
import { requirePermission } from "@/server/auth/session";
import { hasAll } from "@/server/authz/permissions";
import { listBranches } from "@/server/services/branches";
import { listRoles } from "@/server/services/roles";
import { listStaff } from "@/server/services/staff";
import { createStaffAction } from "../actions";

export default async function StaffPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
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

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-stone-600">{t("lead")}</p>
      </div>

      {members.length === 0 ? (
        <p className="text-stone-600">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
          {members.map((m) => (
            <li key={m.membershipId} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="space-y-0.5">
                <p className="font-medium">
                  {m.name} {m.userId === actor.userId && <span className="text-sm font-normal text-stone-500">({t("you")})</span>}
                </p>
                <p className="text-sm text-stone-600">{m.phone ? formatPhone(m.phone) : t("ownerLogin")}</p>
                <p className="text-sm text-stone-600">
                  {m.roles.map(roleLabel).join(", ") || "—"} ·{" "}
                  {m.branchIds.length ? m.branchIds.map(branchName).join(", ") : t("allBranches")}
                </p>
                <p className="text-sm">
                  <span className={m.status === "active" ? "text-green-800" : "text-stone-500"}>
                    {m.status === "active" ? common("active") : common("inactive")}
                  </span>
                  {m.mustChangePassword && <span className="text-amber-800"> · {t("mustChange")}</span>}
                </p>
              </div>
              {m.canManage && (
                <Link href={`/app/${slug}/settings/staff/${m.membershipId}`} className="text-sm text-brand-700 underline">
                  {t("manage")}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-1 font-medium">{t("add")}</h2>
        <p className="mb-4 text-sm text-stone-600">{t("addLead", { slug })}</p>
        <Form action={createStaffAction.bind(null, slug)}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field name="name" label={t("name")} autoComplete="off" />
            <Field name="phone" label={t("phone")} type="tel" autoComplete="off" hint={t("phoneHint")} />
            <Field name="password" label={t("tempPassword")} type="password" autoComplete="new-password" hint={t("tempPasswordHint")} />
          </div>
          <Checkboxes name="roleIds" legend={t("roles")} options={roleOptions} />
          <Checkboxes name="branchIds" legend={t("branches")} options={branchOptions} hint={t(actor.branchIds.length ? "branchesHintScoped" : "branchesHint")} />
          <div className="max-w-xs">
            <Submit>{t("create")}</Submit>
          </div>
        </Form>
      </div>
    </section>
  );
}
