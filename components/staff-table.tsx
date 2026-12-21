import { getTranslations } from "next-intl/server";
import { Stagger, StaggerItem } from "@/components/motion";
import { ArrowLink, Avatar, Badge, table } from "@/components/ui";
import { formatPhone } from "@/lib/validation";
import type { StaffMember } from "@/server/services/staff";

// Staff rows as in the reference's reservation list. `branchName` adds the branches column.
export async function StaffTable({
  slug,
  members,
  actorId,
  branchName,
}: {
  slug: string;
  members: StaffMember[];
  actorId: string;
  branchName?: (id: string) => string;
}) {
  const [t, app, common] = await Promise.all([getTranslations("staff"), getTranslations("app"), getTranslations("common")]);
  const roleLabel = (r: { isSystem: boolean; key: string; name: string }) => (r.isSystem ? app(`roles.${r.key}`) : r.name);
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th scope="col" className={table.th}>{t("colName")}</th>
            <th scope="col" className={table.th}>{t("colPhone")}</th>
            <th scope="col" className={table.th}>{t("roles")}</th>
            {branchName && <th scope="col" className={table.th}>{t("branches")}</th>}
            <th scope="col" className={table.th}>{t("colStatus")}</th>
            <th scope="col" className={table.th}>
              <span className="sr-only">{common("open")}</span>
            </th>
          </tr>
        </thead>
        <Stagger as="tbody" step={0.04}>
          {members.map((m) => (
            <StaggerItem as="tr" key={m.membershipId} className={table.row}>
              <td className={table.td}>
                <div className="flex items-center gap-3">
                  <Avatar name={m.name} />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{m.name}</p>
                    {m.userId === actorId && <p className="text-xs text-slate-500">{t("you")}</p>}
                  </div>
                </div>
              </td>
              <td className={`${table.td} whitespace-nowrap text-slate-600`}>{m.phone ? formatPhone(m.phone) : t("ownerLogin")}</td>
              <td className={`${table.td} text-slate-600`}>{m.roles.map(roleLabel).join(", ") || "—"}</td>
              {branchName && (
                <td className={`${table.td} text-slate-600`}>{m.branchIds.length ? m.branchIds.map(branchName).join(", ") : t("allBranches")}</td>
              )}
              <td className={table.td}>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={m.status === "active" ? "green" : "gray"} dot>
                    {m.status === "active" ? common("active") : common("inactive")}
                  </Badge>
                  {m.mustChangePassword && <Badge tone="amber">{t("mustChange")}</Badge>}
                </div>
              </td>
              <td className={`${table.td} text-right`}>
                {m.canManage && <ArrowLink href={`/app/${slug}/settings/staff/${m.membershipId}`} label={`${t("manage")}: ${m.name}`} />}
              </td>
            </StaggerItem>
          ))}
        </Stagger>
      </table>
    </div>
  );
}
