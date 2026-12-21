import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/page-hero";
import { addMonthsClamped, businessDate } from "@/lib/dates";
import { requirePermission } from "@/server/auth/session";
import { myBranches } from "@/server/services/catalog";
import { PosClient } from "./pos-client";

export default async function PosPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requirePermission(slug, "sale.create");
  const [t, branches] = await Promise.all([getTranslations("pos"), myBranches(member)]);
  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} />
      {branches.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-card">{t("noBranch")}</p>
      ) : (
        <PosClient slug={slug} branches={branches} canInstallment={member.permissions.has("agreement.create")} defaultFirstDue={addMonthsClamped(businessDate(), 1)} />
      )}
    </>
  );
}
