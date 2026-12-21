import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
import { Stagger, StaggerItem } from "@/components/motion";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader } from "@/components/ui";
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
    <>
      <PageHero
        title={role.name}
        breadcrumb={[{ href: `/app/${slug}/settings/roles`, label: t("title") }]}
        badge={
          <Badge tone="violet" dot>
            {t("custom")}
          </Badge>
        }
      />
      <Stagger className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <StaggerItem>
          <Card>
            <Form action={updateRoleAction.bind(null, slug, role.id)}>
              <Field name="roleName" label={t("name")} defaultValue={role.name} autoComplete="off" />
              <Checkboxes name="permissions" legend={t("permissions")} options={permissionOptions} defaults={role.permissions} />
              <p className="text-sm text-slate-500">{t("appliesNow")}</p>
              <div className="max-w-xs">
                <Submit>{common("save")}</Submit>
              </div>
            </Form>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card>
            <CardHeader title={t("delete")} subtitle={t("memberCount", { count: role.members })} />
            <Form action={deleteRoleAction.bind(null, slug, role.id)} className="space-y-3">
              <p className="text-sm text-slate-600 text-pretty">{role.members > 0 ? t("inUse", { count: role.members }) : t("deleteHint")}</p>
              <Submit compact>{t("delete")}</Submit>
            </Form>
          </Card>
        </StaggerItem>
      </Stagger>
    </>
  );
}
