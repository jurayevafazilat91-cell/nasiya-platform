import { getTranslations } from "next-intl/server";
import { isSystemRole } from "@/server/authz/permissions";
import { requireMember } from "@/server/auth/session";

// Store shell. Phase 1 has no modules yet; it proves the tenant, membership and roles resolve.
export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const t = await getTranslations("app");
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <p className="text-sm text-stone-500">{t("dashboardTitle")}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{member.tenant.name}</h1>
        <p className="text-sm text-stone-500">{t("signedInAs", { name: member.user.name })}</p>
      </div>
      <dl className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-stone-500">{t("address")}</dt>
          <dd className="font-mono text-sm">/app/{member.tenant.slug}</dd>
        </div>
        <div>
          <dt className="text-sm text-stone-500">{t("yourRoles")}</dt>
          <dd>{member.roles.map((role) => (isSystemRole(role) ? t(`roles.${role}`) : role)).join(", ")}</dd>
        </div>
      </dl>
      <p className="text-stone-600">{t("phaseNote")}</p>
    </section>
  );
}
