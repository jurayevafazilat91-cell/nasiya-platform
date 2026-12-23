import {
  ArrowUpRight,
  Banknote,
  Camera,
  ChartNoAxesColumn,
  CircuitBoard,
  FileText,
  Headphones,
  Laptop,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Tv,
  Users,
  Wallet,
  Watch,
} from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AgreementCard, DashboardMock, Disc, DottedMap, Flare, ScheduleCard, TilesCard, UzbekistanMap, WeekChart } from "@/components/landing";
import { RevealOnScroll } from "@/components/motion";
import { SiteFooter } from "@/components/site-footer";
import { Story } from "@/components/story";
import { TopBar } from "@/components/top-bar";
import { getSession } from "@/server/auth/session";

// Public landing page after dribbble.com/shots/26991020 (DECISIONS D-027): the same sections and
// proportions, with this product's own words, modules and sample figures. The story of one
// agreement and the closing call are our own additions (D-028).

const MODULES = [
  { key: "pos", Icon: ShoppingCart },
  { key: "credit", Icon: FileText },
  { key: "payments", Icon: Banknote },
  { key: "customers", Icon: Users },
  { key: "cash", Icon: Wallet },
  { key: "reports", Icon: ChartNoAxesColumn },
] as const;

// Light behind the heading, dark at both edges, so one section runs into the next.
const sectionLight = "bg-[linear-gradient(#111015,#1a191e_160px,#16151a_60%,#111015)] lg:bg-[radial-gradient(60%_190px_at_50%_190px,#33313f,transparent),linear-gradient(#111015,#1d1c22_190px,#1a191e_45%,#141318_75%,#111015)]";

export default async function Home() {
  const [t, nav, session] = await Promise.all([getTranslations("home"), getTranslations("nav"), getSession()]);
  const action = { href: session ? "/app" : "/sign-up", label: session ? t("ctaSignedIn") : t("cta") };
  return (
    <>
      <div className="relative overflow-hidden bg-[radial-gradient(80%_230px_at_50%_0,#554f6d,#3a364c_38%,transparent),linear-gradient(#25232e,#17161b_230px,#151419_60%)] lg:bg-[radial-gradient(35%_520px_at_50%_0,#3c394d,#33303f_35%,#211f2c_65%,transparent),linear-gradient(#1c1b22,#16151a_300px,#141318_900px,#030304_1175px)]">
        <RevealOnScroll />
        <DottedMap />
        <TopBar />
        <main>
          <section className="relative px-4 text-center">
            <div className="relative z-10 pt-3 lg:pt-[49px]">
              <p className="hero-beat lit-pill mx-auto flex w-fit items-center gap-2.5 px-4 py-1.5 text-xs text-soft">
                {t("kicker.a")}
                <span aria-hidden className="h-3 w-px bg-white/50" />
                {t("kicker.b")}
              </p>
              <h1 className="hero-beat reveal-blur mx-auto mt-3 max-w-[10.5em] text-[32px] leading-[1] font-medium text-balance [letter-spacing:-0.04em] sm:text-5xl lg:mt-[5px] lg:text-[72px] lg:leading-[70px]">
                {t("title")}
              </h1>
              <p className="hero-beat mx-auto mt-4 max-w-[720px] [--beat:80ms] [--enter-y:8px] text-[15px] leading-[1.45] font-light text-soft text-pretty lg:mt-[15px] lg:text-lg lg:leading-[27px]">{t("lead")}</p>
              <Link href={action.href} className="hero-beat btn-violet mt-6 h-11 px-5 text-base lg:mt-[31px] lg:text-lg [--beat:140ms] [--enter-y:6px]">
                {action.label}
                <ArrowUpRight aria-hidden className="size-4.5" />
              </Link>
            </div>

            <div aria-hidden className="absolute inset-x-0 top-[160px] bottom-[250px] overflow-hidden sm:bottom-[462px] lg:top-[233px] lg:bottom-[560px]">
              <span className="arc -bottom-[214px] size-[370px] bg-[radial-gradient(circle_at_50%_0,#201a32,#1b1628_35%,#17131f_60%)] lg:top-0 lg:bottom-auto lg:size-[876px]" />
              <span className="arc -bottom-[114px] size-[220px] bg-[radial-gradient(circle_at_50%_0,#251d3c,#1e182e_55%,#191524)] lg:top-[76px] lg:bottom-auto lg:size-[520px]" />
            </div>

            <div aria-hidden className="relative mx-auto mt-[42px] max-w-[1280px] lg:mt-[21px] lg:px-10 lg:pt-10 lg:[mask-image:linear-gradient(#000_74%,transparent)]">
              <div className="hero-frame frame-light relative">
                <div className="relative h-[286px] w-[calc(100%+4rem)] overflow-hidden rounded-[14px] border border-[#3a373f] bg-panel sm:h-[498px] lg:h-[660px] lg:w-full">
                  <div className="w-[1200px] origin-top-left scale-[.345] sm:scale-60 lg:w-full lg:min-w-[1080px] lg:scale-100">
                    <DashboardMock />
                  </div>
                </div>
              </div>
            </div>
            <Flare className="hero-glow bottom-[243px] origin-[50%_61%] scale-66 sm:bottom-[455px] lg:bottom-[617px] lg:scale-100" />
          </section>

          <section aria-labelledby="modules" className="px-4 pt-12 pb-14 text-center lg:pt-[140px] lg:pb-[120px]">
            <h2 id="modules" data-reveal="" className="text-[17px] font-light text-soft lg:text-[32px]">
              {t("modules.title")}
            </h2>
            <ul data-reveal="" className="mx-auto mt-8 grid max-w-[1346px] [--reveal-delay:80ms] grid-cols-2 gap-y-6 sm:grid-cols-3 lg:mt-[84px] lg:flex lg:justify-between">
              {MODULES.map(({ key, Icon }, i) => (
                <li
                  key={key}
                  className="relative flex flex-1 items-center justify-center gap-2 text-lg font-medium text-[#b4b3b8] before:absolute before:left-0 before:h-7 before:w-px before:bg-[linear-gradient(transparent,#77757d,transparent)] odd:before:hidden sm:odd:before:block sm:[&:nth-child(3n+1)]:before:hidden lg:text-xl lg:first:before:hidden! lg:[&:nth-child(4)]:before:block! lg:[&:is(:first-child,:last-child)]:text-[#75737b]"
                >
                  <Icon aria-hidden className="size-5" strokeWidth={2.5} />
                  {t(`modules.${key}`)}
                  {i === 0 && <span className="sr-only">,</span>}
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>

      <Story />

      <section id="features" aria-labelledby="features-title" className={`px-4 py-14 lg:py-24 ${sectionLight}`}>
        <div className="mx-auto max-w-[1200px]">
          <h2 id="features-title" data-reveal="" className="mx-auto max-w-[14em] text-center text-2xl leading-[1.05] font-light text-balance lg:text-[56px]">
            {t("features.title")}
          </h2>
          <p data-reveal="" className="mx-auto mt-4 max-w-xl [--reveal-delay:80ms] text-center text-[15px] font-light text-soft text-balance lg:mt-6 lg:text-xl">{t("features.lead")}</p>
          <div className="mt-8 grid gap-4 lg:mt-16 lg:grid-cols-[479fr_210fr_479fr]">
            <Bento title={t("features.dashboard.title")} text={t("features.dashboard.text")} wide className="lg:col-span-2 lg:h-[400px]" glow="-top-8 -right-34 h-[370px] w-[340px] opacity-75">
              <div className="mt-14 -mb-5 lg:mx-auto lg:mt-auto lg:-mb-6 lg:w-[86%]">
                <WeekChart bare className="h-[216px]" />
              </div>
            </Bento>
            <Bento title={t("features.interface.title")} text={t("features.interface.text")} className="h-[400px]" glow="top-32 -right-4 size-[350px] opacity-80" delay="[--reveal-delay:80ms]">
              <div className="relative mx-auto mt-6 h-[230px] w-full max-w-[420px]">
                <div className="card absolute top-0 left-0 h-[214px] w-[266px] p-4">
                  <TilesCard />
                </div>
                <AgreementCard className="absolute! top-[80px] right-0 h-[150px] w-[274px] shadow-2xl shadow-black/60" />
              </div>
            </Bento>
            <Bento title={t("features.schedule.title")} text={t("features.schedule.text")} below className="lg:h-[400px]">
              <ScheduleCard className="mx-auto mb-7 h-[214px] w-full max-w-[416px] [mask-image:linear-gradient(#000_70%,transparent)]" />
            </Bento>
            <Bento title={t("features.audit.title")} text={t("features.audit.text")} below wide className="lg:col-span-2 lg:h-[400px]" glow="-top-9 left-1/2 size-[370px] -translate-x-1/2" delay="[--reveal-delay:80ms]">
              <AuditPicture />
            </Bento>
          </div>
        </div>
      </section>

      <section id="benefits" aria-labelledby="benefits-title" className={`px-4 py-14 lg:py-24 ${sectionLight}`}>
        <div className="mx-auto max-w-[1200px]">
          <h2 id="benefits-title" data-reveal="" className="mx-auto max-w-[16em] text-center text-2xl leading-[1.05] font-light text-balance lg:text-[56px]">
            {t("benefits.title")}
          </h2>
          <div className="mt-8 grid gap-4 lg:mt-16 lg:grid-cols-6">
            <Bento title={t("benefits.isolation.title")} text={t("benefits.isolation.text")} below className="lg:col-span-3 lg:h-[458px]" glow="-top-3 left-1/2 size-[390px] -translate-x-1/2 opacity-70">
              <span className="relative mx-auto my-6 grid size-[230px] place-items-center rounded-full bg-[#2c2645]/40">
                <span className="grid size-[176px] place-items-center rounded-full border border-white/[0.06] bg-[#2f2949]/60">
                  <span className="relative grid size-[116px] place-items-center rounded-full border border-white/10 bg-[linear-gradient(#2a2733,#1a1920)] text-[#a9a7b1]">
                    <CircuitBoard className="size-16" strokeWidth={1.25} />
                    <ShieldCheck className="absolute right-5 bottom-6 size-10 fill-[#a9a7b1] text-[#23212a]" strokeWidth={1.75} />
                  </span>
                </span>
              </span>
            </Bento>
            <Bento title={t("benefits.goods.title")} text={t("benefits.goods.text")} className="h-[458px] lg:col-span-3" glow="top-[108px] left-1/2 size-[380px] -translate-x-1/2 opacity-65" delay="[--reveal-delay:80ms]">
              <OrbitPicture />
            </Bento>
            <Bento title={t("benefits.portal.title")} text={t("benefits.portal.text")} below className="h-[520px] lg:col-span-2 lg:h-[562px]" glow="-inset-x-28 -top-10 bottom-0 opacity-40">
              <div className="relative mt-14 mb-auto flex flex-col items-center">
                <AgreementCard className="z-10 h-[148px] w-full max-w-[276px] shadow-[0_18px_0_-12px_#15131c,0_32px_0_-20px_#17142180]" />
                <span className="absolute top-[108px] size-[302px] overflow-hidden rounded-full bg-[linear-gradient(#2b2250,#1c1928_60%)] shadow-[inset_9px_-2px_12px_-4px_rgb(255_255_255/0.4),inset_-9px_-2px_12px_-4px_rgb(255_255_255/0.4)] [mask-image:linear-gradient(#000_45%,transparent_82%)]">
                  <span className="absolute inset-x-14 top-8 h-36 bg-[radial-gradient(circle,rgb(255_255_255/0.13)_1.3px,transparent_1.6px)] bg-size-[5.6px_5.6px] [mask-image:radial-gradient(closest-side,#000_40%,transparent)]" />
                </span>
              </div>
            </Bento>
            <Bento title={t("benefits.terms.title")} text={t("benefits.terms.text")} className="h-[520px] lg:col-span-2 lg:h-[562px]" glow="-inset-x-20 top-10 bottom-0 opacity-45" delay="[--reveal-delay:70ms]">
              <TermsPicture />
            </Bento>
            <Bento title={t("benefits.reports.title")} text={t("benefits.reports.text")} below className="h-[520px] lg:col-span-2 lg:h-[562px]" glow="-inset-x-10 -top-40 h-80 opacity-25" delay="[--reveal-delay:130ms]">
              <LinePicture />
            </Bento>
          </div>
        </div>
      </section>

      <section aria-labelledby="start-title" className="relative overflow-hidden bg-[linear-gradient(#111015,#030304_45%)] px-4 pt-24 pb-28 text-center lg:pt-52 lg:pb-60">
        <span aria-hidden className="absolute top-1/2 left-1/2 h-[420px] w-[1100px] max-w-[180vw] -translate-1/2 bg-[radial-gradient(closest-side,#4c2a9e,#2a1d52_45%,transparent)] opacity-60" />
        <UzbekistanMap className="absolute top-1/2 left-1/2 w-[660px] max-w-none -translate-1/2 opacity-[.13] lg:w-[1040px]" />
        <div className="relative">
          <h2 id="start-title" data-reveal="" className="mx-auto max-w-[12em] text-[32px] leading-[1.02] font-medium text-balance lg:text-[72px]">
            {t("start.title")}
          </h2>
          <p data-reveal="" className="mx-auto mt-4 max-w-xl [--reveal-delay:80ms] text-[15px] font-light text-soft text-balance lg:mt-6 lg:text-xl">{t("start.text")}</p>
          <div data-reveal="" className="mt-7 flex flex-wrap items-center justify-center gap-3 [--reveal-delay:140ms] lg:mt-9">
            <Link href={action.href} className="btn-violet h-11 px-5 text-base lg:text-lg">
              {action.label}
              <ArrowUpRight aria-hidden className="size-4.5" />
            </Link>
            <Link href="/pricing" className="btn h-11 rounded-full px-5 text-base font-light lg:text-lg">
              {nav("pricing")}
            </Link>
          </div>
        </div>
      </section>

      <div className="bg-night">
        <SiteFooter />
      </div>
    </>
  );
}

// A picture card: the title above the picture or below it. The picture is decorative.
function Bento({
  title,
  text,
  below = false,
  wide = false,
  glow,
  className = "",
  delay = "",
  children,
}: {
  title: string;
  text: string;
  below?: boolean;
  wide?: boolean;
  glow?: string;
  className?: string;
  delay?: string;
  children: ReactNode;
}) {
  return (
    <article data-reveal="" className={`card relative flex flex-col overflow-hidden p-5 lg:p-6 ${below ? "justify-end" : ""} ${delay} ${className}`}>
      {glow && <span aria-hidden className={`glow ${glow}`} />}
      <div className={`relative ${below ? "order-last" : ""}`}>
        <h3 className="pb-1 text-[22px] leading-tight font-light lg:text-[29px]">{title}</h3>
        <p className={`mt-2 max-w-[410px] text-[15px] leading-snug font-light text-[#c6c5cb] text-pretty lg:text-lg lg:leading-[27px] ${wide ? "lg:max-w-none" : ""}`}>{text}</p>
      </div>
      <div aria-hidden className="relative flex flex-1 flex-col">
        {children}
      </div>
    </article>
  );
}

function AuditPicture() {
  const nodes = [
    { Icon: Banknote, place: "top-[18px] left-[12%]", delay: "[--pop-delay:150ms]" },
    { Icon: FileText, place: "top-[18px] right-[12%]", delay: "[--pop-delay:220ms]" },
    { Icon: ShoppingCart, place: "bottom-[18px] left-[12%]", delay: "[--pop-delay:280ms]" },
    { Icon: Wallet, place: "right-[12%] bottom-[18px]", delay: "[--pop-delay:330ms]" },
  ];
  return (
    <div className="relative mb-4 h-[250px]">
      <svg viewBox="0 0 660 250" preserveAspectRatio="none" className="pop-in absolute inset-0 size-full [--pop-delay:350ms] [--pop-from:1]" fill="none" stroke="url(#wire)">
        <defs>
          <linearGradient id="wire" gradientUnits="userSpaceOnUse" x1="130" x2="530">
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".3" stopColor="#fff" stopOpacity=".35" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".15" />
            <stop offset=".7" stopColor="#fff" stopOpacity=".35" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path vectorEffect="non-scaling-stroke" d="M130 42H240Q254 42 262 53L300 100M530 42H420Q406 42 398 53L360 100M130 208H240Q254 208 262 197L300 150M530 208H420Q406 208 398 197L360 150" />
      </svg>
      {nodes.map(({ Icon, place, delay }) => (
        <Disc key={place} className={`pop-in absolute size-12 ${place} ${delay}`}>
          <Icon className="size-5" />
        </Disc>
      ))}
      <span className="pop-in [--pop-delay:550ms] absolute top-1/2 left-1/2 grid size-[92px] -translate-1/2 place-items-center rounded-full border border-white/[0.06] bg-white/[0.03]">
        <Disc className="size-[70px]">
          <ShieldCheck className="size-8 fill-[#c9c7d1] text-[#2b2833]" />
        </Disc>
      </span>
    </div>
  );
}

function OrbitPicture() {
  const items = [
    { Icon: Smartphone, at: "top-0 left-[70%]", delay: "[--pop-delay:150ms]" },
    { Icon: Laptop, at: "top-[9%] left-[26%]", delay: "[--pop-delay:230ms]" },
    { Icon: Headphones, at: "top-[39%] left-[79%]", delay: "[--pop-delay:300ms]" },
    { Icon: Watch, at: "top-[40%] -left-[8%]", delay: "[--pop-delay:360ms]" },
    { Icon: Tv, at: "top-[71%] left-[20%]", delay: "[--pop-delay:410ms]" },
    { Icon: Camera, at: "top-[82%] left-[72%]", delay: "[--pop-delay:450ms]" },
  ];
  return (
    <div className="relative mx-auto mt-5 size-[290px] shrink-0">
      <span className="absolute inset-0 rounded-full bg-[#2c2645]/35" />
      <span className="absolute inset-[42px] rounded-full border border-white/[0.06] bg-[#2f2949]/50" />
      <span className="absolute inset-[76px] grid place-items-center rounded-full border border-white/10 bg-[linear-gradient(#2a2733,#1a1920)]">
        <svg viewBox="0 0 24 24" className="size-14 fill-[#a9a7b1]">
          <path d="M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0Z" />
        </svg>
      </span>
      {items.map(({ Icon, at, delay }) => (
        <Disc key={at} className={`pop-in absolute size-[42px] ${at} ${delay}`}>
          <Icon className="size-4.5" />
        </Disc>
      ))}
    </div>
  );
}

async function TermsPicture() {
  const t = await getTranslations("home.mock");
  const plate = (label: string, value: string, className: string) => (
    <span className={`absolute flex items-center gap-3 rounded-lg border border-white/[0.06] bg-[linear-gradient(#121116,#1b1a20)] py-2.5 pr-3 pl-4 shadow-[0_12px_0_-7px_#16151b,0_22px_0_-14px_#13111a] -rotate-9 -skew-x-1 ${className}`}>
      <span className="text-[13px] text-[#77757d]">{label}</span>
      <span className="rounded-md border border-white/[0.06] bg-[linear-gradient(#26252b,#1f1e24)] px-3 py-3 text-[21px] leading-none font-light">{value}</span>
    </span>
  );
  return (
    <div className="relative mx-auto mt-10 h-[330px] w-full max-w-[292px]">
      {plate(t("cash"), "4 250 000", "pop-in [--pop-delay:200ms] top-14 left-0")}
      <span className="absolute top-[110px] right-0 h-28 w-36 bg-[radial-gradient(circle,rgb(255_255_255/0.11)_1.4px,transparent_1.7px)] bg-size-[5.6px_5.6px] [mask-image:radial-gradient(closest-side,#000_30%,transparent)]" />
      <svg viewBox="0 0 24 24" className="absolute top-[136px] left-[46%] size-13 -translate-x-1/2 -rotate-9" fill="none" stroke="#474256" strokeWidth="3" strokeLinejoin="round">
        <path d="M4.5 18V8a3.75 3.75 0 0 1 7.5 0v8a3.75 3.75 0 0 0 7.5 0V6" />
        <path fill="#474256" strokeWidth="1" d="M1 17.5h7L4.500 22.500zM16 6.500h7L19.500 1.500z" />
      </svg>
      {plate(t("credit"), "4 890 000", "pop-in [--pop-delay:350ms] top-[206px] right-0")}
    </div>
  );
}

function LinePicture() {
  const line = "M4 107.6Q16.1 106.8 22.1 104.1Q28.1 101.5 34.2 97Q40.2 92.6 45.2 87.7Q50.2 82.8 52.9 82.4Q55.5 82 61.9 76.5Q68.3 71 71.1 70.8Q74 70.6 76 69.4Q78 68.2 81.8 68.8Q85.6 69.4 87.4 68.4Q89.2 67.4 92.9 67.4Q96.5 67.4 103.7 65.3Q110.9 63.3 113.8 63.9Q116.6 64.5 121.6 62.3Q126.6 60.1 131.7 56.6Q136.7 53.2 143.7 47.5Q150.8 41.8 154.8 41.4Q158.8 41 163.8 40.8Q168.8 40.6 173.9 38.1Q178.9 35.7 183.9 30.8Q188.9 25.9 195 23.9Q201 21.9 205 22.7Q209.1 23.5 215.7 27.6Q222.3 31.6 224.7 31.8Q227.1 32 229.8 33.2Q232.4 34.5 234.8 33.5Q237.2 32.4 245.2 27.4Q253.3 22.3 258.3 22.3Q263.3 22.3 267.4 22.5Q271.4 22.7 275.4 21.3Q279.4 19.8 283 17.4Q286.6 15 288.9 15.4Q291.1 15.8 293.1 14Q295.1 12.1 298.3 11.9Q301.5 11.7 305.5 9.9Q309.6 8.1 312.8 6L316 4";
  return (
    <div className="relative -mx-1 mb-6 flex-1 lg:mt-12">
      <svg viewBox="-2 -8 332 320" preserveAspectRatio="none" className="draw absolute inset-0 size-full">
        <defs>
          <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#6d40d2" stopOpacity=".5" />
            <stop offset="1" stopColor="#6d40d2" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line}V308H4Z`} fill="url(#area)" />
        <path d="M58 72V308M112 52V308M166 24V308M220 34V308M274 12V308" stroke="#fff" strokeOpacity=".06" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        <path d={line} fill="none" stroke="#846ecc" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="pop-in [--pop-delay:1000ms] absolute top-[1.8%] right-[2.4%] size-3.5 rounded-full border-2 border-[#6d40d2] bg-[#40297b]" />
    </div>
  );
}
