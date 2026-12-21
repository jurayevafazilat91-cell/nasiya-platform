import { getTranslations } from "next-intl/server";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
import { Stagger, StaggerItem } from "@/components/motion";
import { HeroButton, PageHero } from "@/components/page-hero";
import { ArrowLink, Badge, Card, CardHeader, table } from "@/components/ui";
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
    <>
      <PageHero title={t("title")} lead={t("lead")} actions={<HeroButton href="#add">{t("add")}</HeroButton>} />
      <Stagger className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <StaggerItem>
          <Card>
            <CardHeader title={t("list")} subtitle={t("listLead")} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th scope="col" className={table.th}>{t("colName")}</th>
                    <th scope="col" className={table.th}>{t("colType")}</th>
                    <th scope="col" className={table.th}>{t("colPermissions")}</th>
                    <th scope="col" className={table.th}>{t("colMembers")}</th>
                    <th scope="col" className={table.th}>
                      <span className="sr-only">{t("edit")}</span>
                    </th>
                  </tr>
                </thead>
                <Stagger as="tbody" step={0.04}>
                  {list.map((role) => {
                    const name = role.isSystem ? app(`roles.${role.key}`) : role.name;
                    return (
                      <StaggerItem as="tr" key={role.id} className={table.row}>
                        <td className={`${table.td} font-bold`}>{name}</td>
                        <td className={table.td}>
                          <Badge tone={role.isSystem ? "gray" : "violet"} dot>
                            {role.isSystem ? t("system") : t("custom")}
                          </Badge>
                        </td>
                        <td className={`${table.td} text-slate-600`}>{t("permissionCount", { count: role.permissions.length })}</td>
                        <td className={`${table.td} text-slate-600`}>{t("memberCount", { count: role.members })}</td>
                        <td className={`${table.td} text-right`}>
                          {!role.isSystem && <ArrowLink href={`/app/${slug}/settings/roles/${role.id}`} label={`${t("edit")}: ${name}`} />}
                        </td>
                      </StaggerItem>
                    );
                  })}
                </Stagger>
              </table>
            </div>
          </Card>
        </StaggerItem>
        <StaggerItem id="add" className="scroll-mt-4">
          <Card>
            <CardHeader title={t("add")} />
            <Form action={createRoleAction.bind(null, slug)}>
              <Field name="roleName" label={t("name")} autoComplete="off" />
              <Checkboxes name="permissions" legend={t("permissions")} options={permissionOptions} />
              <Submit>{t("create")}</Submit>
            </Form>
          </Card>
        </StaggerItem>
      </Stagger>
    </>
  );
}
