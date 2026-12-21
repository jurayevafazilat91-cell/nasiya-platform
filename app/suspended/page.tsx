import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/components/data";
import { Card } from "@/components/ui";

// Where staff of a suspended store land (requireMember redirects here, PRD P-1). Data is kept;
// the platform admin reactivates the store.
export default async function SuspendedPage() {
  const t = await getTranslations("suspended");
  return (
    <PublicShell title={t("title")} lead={t("lead")}>
      <Card className="text-sm text-slate-600">
        <p>{t("body")}</p>
        <Link href="/app" className="mt-4 inline-block font-bold text-brand-700 hover:underline">
          {t("back")}
        </Link>
      </Card>
    </PublicShell>
  );
}
