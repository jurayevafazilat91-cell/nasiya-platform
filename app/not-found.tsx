import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/page-hero";
import { TopBar } from "@/components/top-bar";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <>
      <TopBar />
      <main>
        <PageHero
          title={t("title")}
          actions={
            <Link href="/" className="pressable inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-ink-950 hover:bg-white/90">
              <ArrowLeft aria-hidden className="size-4" />
              {t("back")}
            </Link>
          }
        >
          <p aria-hidden className="select-none text-[96px] font-extrabold leading-none tracking-tighter text-white/10 sm:text-[140px]">
            404
          </p>
        </PageHero>
      </main>
    </>
  );
}
