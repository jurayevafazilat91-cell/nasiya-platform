import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
import { PERMISSIONS } from "@/server/authz/permissions";
import { requirePermission } from "@/server/auth/session";
import { listRoles } from "@/server/services/roles";
import { deleteRoleAction, updateRoleAction } from "../../actions";

export default async function RolePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const actor = await requirePermission(slug, "store.settings");
  const [list, t, common, perm] = await Promise.all([
    listRoles(actor),
    getTranslations("roles"),
    getTranslations("common"),
    getTranslations("permissions"),
  ]);
  const role = list.find((r) => r.id === id && !r.isSystem);
  if (!role) notFound();
  const permissionOptions = PERMISSIONS.map((p) => ({ value: p, label: perm(p.replace(".", "_")) }));
  return (
    <section className="space-y-6">
      <Link href={`/app/${slug}/settings/roles`} className="text-sm text-brand-700 underline">
        ← {t("title")}
      </Link>
      <h1 className="text-2xl font-semibold">{role.name}</h1>
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <Form action={updateRoleAction.bind(null, slug, role.id)}>
          <Field name="roleName" label={t("name")} defaultValue={role.name} autoComplete="off" />
          <Checkboxes name="permissions" legend={t("permissions")} options={permissionOptions} defaults={role.permissions} />
          <p className="text-sm text-stone-500">{t("appliesNow")}</p>
          <div className="max-w-xs">
            <Submit>{common("save")}</Submit>
          </div>
        </Form>
      </div>
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <Form action={deleteRoleAction.bind(null, slug, role.id)} className="space-y-2">
          <p className="text-sm text-stone-600">{role.members > 0 ? t("inUse", { count: role.members }) : t("deleteHint")}</p>
          <Submit compact>{t("delete")}</Submit>
        </Form>
      </div>
    </section>
  );
}
