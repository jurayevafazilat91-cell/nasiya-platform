import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
import { PERMISSIONS } from "@/server/authz/permissions";
import { requirePermission } from "@/server/auth/session";
import { listRoles } from "@/server/services/roles";
import { createRoleAction } from "../actions";

export default async function RolesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const actor = await requirePermission(slug, "store.settings");
  const [list, t, app, perm] = await Promise.all([
    listRoles(actor),
    getTranslations("roles"),
    getTranslations("app"),
    getTranslations("permissions"),
  ]);
  const permissionOptions = PERMISSIONS.map((p) => ({ value: p, label: perm(p.replace(".", "_")) }));
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-stone-600">{t("lead")}</p>
      </div>

      <ul className="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
        {list.map((role) => (
          <li key={role.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <p className="font-medium">{role.isSystem ? app(`roles.${role.key}`) : role.name}</p>
              <p className="text-sm text-stone-500">
                {role.isSystem ? t("system") : t("custom")} · {t("permissionCount", { count: role.permissions.length })} ·{" "}
                {t("memberCount", { count: role.members })}
              </p>
            </div>
            {!role.isSystem && (
              <Link href={`/app/${slug}/settings/roles/${role.id}`} className="text-sm text-brand-700 underline">
                {t("edit")}
              </Link>
            )}
          </li>
        ))}
      </ul>

      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-4 font-medium">{t("add")}</h2>
        <Form action={createRoleAction.bind(null, slug)}>
          <Field name="roleName" label={t("name")} autoComplete="off" />
          <Checkboxes name="permissions" legend={t("permissions")} options={permissionOptions} />
          <div className="max-w-xs">
            <Submit>{t("create")}</Submit>
          </div>
        </Form>
      </div>
    </section>
  );
}
