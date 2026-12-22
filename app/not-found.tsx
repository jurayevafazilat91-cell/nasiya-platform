import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/components/data";
import { TopBar } from "@/components/top-bar";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <PublicShell
      header={<TopBar />}
      kicker="404"
      title={t("title")}
      actions={
        <Link href="/" className="btn-violet">
          <ArrowLeft aria-hidden className="size-4" />
          {t("back")}
        </Link>
      }
    />
  );
}
