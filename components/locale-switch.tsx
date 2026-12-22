"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { setLocale } from "@/app/actions";
import { SPRING } from "@/components/motion";

// UZ/RU segmented switch; the lit box slides to the chosen language.
export function LocaleSwitch({ locale, locales, label }: { locale: string; locales: readonly string[]; label: string }) {
  const id = useId(); // a page may show the switch twice (bar and phone menu)
  return (
    <form action={setLocale} aria-label={label} className="flex w-fit rounded-[10px] border border-line bg-[#17161b] p-0.5">
      {locales.map((l) => (
        <button
          key={l}
          name="locale"
          value={l}
          aria-pressed={l === locale}
          className="relative rounded-lg px-2.5 py-1.5 text-xs text-dim uppercase transition-colors hover:text-white aria-pressed:text-white"
        >
          {l === locale && <motion.span layoutId={id} transition={SPRING} className="card-inner absolute inset-0 rounded-lg!" />}
          <span className="relative">{l}</span>
        </button>
      ))}
    </form>
  );
}
