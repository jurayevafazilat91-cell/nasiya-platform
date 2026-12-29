import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/page-hero";
import { addMonthsClamped, businessDate } from "@/lib/dates";
import { titled } from "@/lib/title";
import { requireMember } from "@/server/auth/session";
import { PosClient } from "./pos-client";

export const generateMetadata = titled("pos.title");

export default async function PosPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await requireMember(slug);
  const t = await getTranslations("pos");
  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} />
      <PosClient slug={slug} defaultFirstDue={addMonthsClamped(businessDate(), 1)} />
    </>
  );
}
