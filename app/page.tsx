import { ArrowUpRight, CalendarClock, ScrollText, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Reveal, Stagger, StaggerItem } from "@/components/motion";
import { TopBar } from "@/components/top-bar";
import { Card } from "@/components/ui";
import { getSession } from "@/server/auth/session";

const FEATURES = [
  { key: "schedule", Icon: CalendarClock, tone: "bg-brand-500", place: "left-0 top-0 rotate-[-4deg]", delay: "0s" },
  { key: "roles", Icon: ShieldCheck, tone: "bg-green-600", place: "right-0 top-28 z-10 rotate-[3deg]", delay: "-2s" },
  { key: "audit", Icon: ScrollText, tone: "bg-ink-950", place: "bottom-0 left-8 rotate-[-2deg]", delay: "-4s" },
] as const;

export default async function Home() {
  const [t, session] = await Promise.all([getTranslations("home"), getSession()]);
  return (
    <>
      <TopBar />
      <main>
        <section className="relative overflow-hidden rounded-b-3xl bg-ink-950 px-5 pb-14 pt-10 text-white sm:px-10 sm:pb-20 sm:pt-16">
          <div aria-hidden className="pointer-events-none absolute -right-32 top-1/4 size-[520px] rounded-full bg-brand-500/20 blur-3xl" />
          <div className="relative grid items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
            <Reveal blur className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-white/80 ring-1 ring-white/10">
                <span aria-hidden className="size-1.5 rounded-full bg-brand-400" />
                {t("kicker")}
              </span>
              <h1 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight text-balance sm:text-6xl">{t("title")}</h1>
              <p className="mt-5 max-w-xl text-lg text-white/65 text-pretty">{t("lead")}</p>
              <Link
                href={session ? "/app" : "/sign-up"}
                className="group pressable mt-8 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3.5 font-bold shadow-lg shadow-brand-600/30 hover:bg-brand-700"
              >
                {session ? t("ctaSignedIn") : t("cta")}
                <ArrowUpRight aria-hidden className="size-4 transition-transform duration-200 ease-(--ease-out) group-hover:rotate-45" />
              </Link>
            </Reveal>
            {/* Decorative: the same three features, floating; the real ones are below. */}
            <div aria-hidden className="relative hidden h-[380px] lg:block">
              {FEATURES.map(({ key, Icon, tone, place, delay }, i) => (
                <Reveal key={key} delay={0.2 + i * 0.12} className={`absolute w-72 ${place}`}>
                  <div className="animate-float rounded-2xl bg-white p-5 text-ink-950 shadow-2xl shadow-black/40" style={{ animationDelay: delay }}>
                    <span className={`grid size-10 place-items-center rounded-full text-white ${tone}`}>
                      <Icon className="size-5" />
                    </span>
                    <p className="mt-4 font-bold">{t(`features.${key}`)}</p>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{t(`points.${key}`)}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="features" className="mt-10 px-1">
          <h2 id="features" className="text-2xl font-bold tracking-tight">
            {t("featuresTitle")}
          </h2>
          <Stagger className="mt-5 grid gap-4 md:grid-cols-3" delay={0.3}>
            {FEATURES.map(({ key, Icon, tone }) => (
              <StaggerItem key={key}>
                <Card className="h-full transition-[box-shadow,translate] duration-300 ease-(--ease-out) hover:-translate-y-1 hover:shadow-lift">
                  <span className={`grid size-11 place-items-center rounded-full text-white ${tone}`}>
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-bold">{t(`features.${key}`)}</h3>
                  <p className="mt-1.5 text-slate-600 text-pretty">{t(`points.${key}`)}</p>
                </Card>
              </StaggerItem>
            ))}
          </Stagger>
        </section>
      </main>
    </>
  );
}
