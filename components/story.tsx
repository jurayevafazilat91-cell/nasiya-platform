"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui";
import { formatUzs } from "@/lib/money";
import { LATE_MONTH, MARKS, STORY, storyAt } from "@/lib/story";

// "One phone, twelve payments": a tall section whose picture stays on screen while the page scrolls
// through one sample agreement. All words are in the server HTML; three.js and GSAP load once the
// visitor scrolls towards it. The `still:` layout (reduced motion, no JavaScript, failed load) shows the
// four steps as a plain list.

const STEPS = ["sale", "schedule", "payments", "closed"] as const;
const SUMS = {
  total: formatUzs(STORY.total),
  down: formatUzs(STORY.down),
  credit: formatUzs(STORY.total - STORY.down),
  monthly: formatUzs(STORY.monthly),
  months: STORY.months,
  late: LATE_MONTH,
};
const MONTHS = Array.from({ length: STORY.months }, (_, i) => i + 1);

export function Story() {
  const t = useTranslations("home.story");
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => storyAt(0));

  useEffect(() => {
    const el = section.current!;
    const parts = { section: el, stage: stage.current!, picture: picture.current! };
    let stop: (() => void) | undefined;
    let gone = false;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setNow(storyAt(MARKS.end));
        import("./story-scene")
          .then(({ playStory }) => playStory(parts, setNow))
          .then((end) => {
            if (gone) end();
            else stop = end;
          })
          .catch(() => {
            el.dataset.still = "";
            setNow(storyAt(MARKS.end));
          });
      },
      { rootMargin: "100% 0px" },
    );
    // The first scroll starts it: on a phone the section is near from the start, and the scene must
    // not compete with the page that is still loading.
    const begin = () => near.observe(el);
    if (window.scrollY > 0) begin();
    else window.addEventListener("scroll", begin, { once: true, passive: true });
    return () => {
      gone = true;
      window.removeEventListener("scroll", begin);
      near.disconnect();
      stop?.();
    };
  }, []);

  const status = now.late ? (["pink", "late"] as const) : now.step === 0 ? (["gray", "new"] as const) : now.step === 3 ? (["green", "closed"] as const) : (["blue", "active"] as const);

  return (
    <section ref={section} id="how" aria-labelledby="how-title" className="relative h-[400svh] bg-[linear-gradient(#030304_70%,#111015)] still:h-auto">
      <div ref={stage} className="group/stage sticky top-0 isolate h-svh overflow-hidden still:relative still:h-auto">
        <span aria-hidden className="absolute -z-10 top-[34%] left-1/2 size-[620px] -translate-1/2 rounded-full bg-[radial-gradient(closest-side,#2a1d52,#1a1334_45%,transparent)] opacity-70 lg:top-1/2 lg:left-[70%] lg:size-[960px]" />
        <div className="relative mx-auto grid h-full max-w-[1200px] grid-rows-[auto_minmax(0,1fr)_auto_auto] gap-y-4 px-4 py-6 lg:grid-cols-[400px_minmax(0,1fr)] lg:grid-rows-[1fr_auto_1fr] lg:gap-x-16 lg:gap-y-8 xl:px-0 still:py-16">
          <h2 id="how-title" className="text-center text-[28px] leading-[1.05] font-light text-balance lg:self-end lg:text-left lg:text-[clamp(32px,5.8svh,52px)]">
            {t("title")}
          </h2>

          <div ref={picture} aria-hidden className="relative min-h-0 lg:col-start-2 lg:row-span-3 lg:row-start-1 still:h-[380px] lg:still:h-[560px]">
            <Clock paid={now.paid} late={now.late} />
          </div>

          <ol className="grid lg:block still:block">
            {STEPS.map((key, i) => (
              <li
                key={key}
                data-active={i === now.step || undefined}
                className="group/step relative text-center opacity-0 transition-opacity duration-300 [grid-area:1/1] data-active:opacity-100 lg:pb-5 lg:pl-6 lg:text-left lg:opacity-100 still:pb-5 still:opacity-100"
              >
                <span aria-hidden className={`absolute inset-y-0 left-0 hidden w-0.5 transition-colors duration-300 lg:block ${i <= now.step ? "bg-brand-400" : "bg-white/10"}`} />
                <h3 className="text-xl font-medium transition-colors duration-300 lg:text-dim lg:group-data-active/step:text-white still:text-white!">{t(`${key}.title`)}</h3>
                <div className="grid transition-[grid-template-rows] duration-300 ease-(--ease-out) lg:grid-rows-[0fr] lg:group-data-active/step:grid-rows-[1fr] still:grid-rows-[1fr]!">
                  <p className="mx-auto max-w-[400px] overflow-hidden text-[15px] leading-relaxed font-light text-soft text-pretty lg:mx-0 lg:text-base">
                    <span className="block pt-1.5">{t(`${key}.text`, SUMS)}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>

          {/* The agreement's running total. The steps above say the same in words. */}
          <div aria-hidden className="card p-4 lg:self-start lg:p-5">
            <div className="flex items-center justify-between text-sm font-light text-dim">
              {t("rest")}
              <Badge tone={status[0]} dot>
                {t(`status.${status[1]}`)}
              </Badge>
            </div>
            <p className="mt-2 text-[28px] leading-none font-light tabular-nums lg:mt-3 lg:text-[34px]">
              {formatUzs(now.rest)} <span className="text-[0.5em] text-dim">UZS</span>
            </p>
            <div className="mt-4 flex gap-1">
              {MONTHS.map((m) => (
                <span key={m} className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${m <= now.paid ? "bg-brand-400" : now.late && m === LATE_MONTH ? "bg-down" : "bg-white/10"}`} />
              ))}
            </div>
            <p className="mt-2.5 flex justify-between text-xs text-dim tabular-nums">
              <span>{t("paid", { paid: now.paid, months: STORY.months })}</span>
              <span>{t("monthly", { sum: formatUzs(STORY.monthly) })}</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// The same picture drawn flat: a phone inside a clock of twelve payments. It is there before the 3D
// scene has loaded, and stays where there is no WebGL.
function Clock({ paid, late }: { paid: number; late: boolean }) {
  return (
    <svg viewBox="-3 -3 6 6" className="absolute inset-0 size-full transition-opacity duration-500 group-data-ready/stage:opacity-0">
      <defs>
        <linearGradient id="clock-screen" x1="0" y1="0" x2=".4" y2="1">
          <stop stopColor="#1b1430" />
          <stop offset="1" stopColor="#6d40d2" />
        </linearGradient>
      </defs>
      <rect x="-.72" y="-1.45" width="1.44" height="2.9" rx=".24" fill="url(#clock-screen)" stroke="#6b6878" strokeWidth=".05" />
      <path fill="#fff" fillOpacity=".9" d="M0-.42C.03-.17.17-.03.42 0 .17.03.03.17 0 .42-.03.17-.17.03-.42 0-.17-.03-.03-.17 0-.42Z" />
      {MONTHS.map((m) => {
        const a = (m * Math.PI) / 6;
        const [x, y] = [Math.sin(a) * 2.3, -Math.cos(a) * 2.3].map((n) => n.toFixed(3));
        const tone = m <= paid ? "fill-brand-500 stroke-brand-300" : late && m === LATE_MONTH ? "fill-down/60 stroke-down" : "fill-raised stroke-[#55535d]";
        return (
          <g key={m} transform={`translate(${x} ${y})`}>
            <circle r=".4" strokeWidth=".03" className={`transition-colors duration-200 ${tone}`} />
            <text textAnchor="middle" y=".12" fontSize=".34" fill="#fff" className="font-display">
              {m}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
