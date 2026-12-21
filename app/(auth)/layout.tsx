import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion";
import { TopBar } from "@/components/top-bar";

// Layout only: each page checks the session itself. The white form card overlaps the dark
// panel's lower edge, like the floating card in the reference.
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("home");
  return (
    <>
      <TopBar />
      <div className="relative overflow-hidden rounded-b-3xl bg-ink-950 px-4 pb-36 pt-8 text-center text-white sm:pt-12">
        <div aria-hidden className="pointer-events-none absolute -left-24 top-16 size-[440px] rounded-full bg-brand-500/20 blur-3xl" />
        <Reveal blur className="relative mx-auto max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white/80 ring-1 ring-white/10">
            <span aria-hidden className="size-1.5 rounded-full bg-brand-400" />
            {t("kicker")}
          </span>
          <p className="mt-4 text-2xl font-bold tracking-tight text-balance sm:text-3xl">{t("title")}</p>
        </Reveal>
      </div>
      <main className="relative -mt-28 px-2 sm:px-4">
        <Reveal delay={0.12} className="mx-auto max-w-md rounded-3xl bg-white p-6 shadow-lift sm:p-8">
          {children}
        </Reveal>
      </main>
    </>
  );
}
