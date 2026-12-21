"use client";

import { motion } from "motion/react";
import { setLocale } from "@/app/actions";
import { SPRING } from "@/components/motion";

// UZ/RU segmented switch on the dark bar; the white pill slides to the chosen language.
export function LocaleSwitch({ locale, locales, label }: { locale: string; locales: readonly string[]; label: string }) {
  return (
    <form action={setLocale} aria-label={label} className="flex rounded-full bg-white/[0.06] p-1 ring-1 ring-white/10">
      {locales.map((l) => (
        <button
          key={l}
          name="locale"
          value={l}
          aria-pressed={l === locale}
          className="relative rounded-full px-2.5 py-1 text-xs font-bold uppercase text-white/60 transition-colors hover:text-white aria-pressed:text-ink-950"
        >
          {l === locale && <motion.span layoutId="locale-pill" transition={SPRING} className="absolute inset-0 rounded-full bg-white" />}
          <span className="relative">{l}</span>
        </button>
      ))}
    </form>
  );
}
