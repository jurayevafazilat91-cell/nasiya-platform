"use client";
import { motion } from "motion/react";
import { Ikat } from "../Ikat";

export function CardPreview({ number, name, exp, cvc, flipped }: { number: string; name: string; exp: string; cvc: string; flipped: boolean }) {
  const shown = (number + "•".repeat(16)).slice(0, 16).replace(/(.{4})/g, "$1 ").trim();
  return (
    <div className="mx-auto w-full max-w-sm [perspective:1200px]" aria-hidden>
      <motion.div
        className="relative aspect-[1.586] [transform-style:preserve-3d]"
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 20 }}
      >
        <div className="absolute inset-0 overflow-hidden rounded-3xl bg-[#14205e] p-6 text-white shadow-2xl [backface-visibility:hidden]">
          <Ikat className="absolute inset-0 opacity-25" still />
          <div className="relative flex h-full flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-semibold">bozor pay</span>
              <span className="h-8 w-11 rounded-md bg-gradient-to-br from-[#f7d774] to-[#c9a227]" />
            </div>
            <p className="font-mono text-xl tracking-[0.12em] tabular">{shown}</p>
            <div className="flex justify-between font-mono text-xs uppercase">
              <span className="truncate">{name || "KARTA EGASI"}</span>
              <span>{exp || "OO/YY"}</span>
            </div>
          </div>
        </div>
        <div className="absolute inset-0 overflow-hidden rounded-3xl bg-[#14205e] text-white shadow-2xl [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <div className="mt-7 h-11 bg-black/80" />
          <div className="mx-6 mt-5 flex items-center justify-end rounded-md bg-white px-3 py-2 font-mono text-sm text-[#12162b]">{cvc || "•••"}</div>
          <p className="mx-6 mt-3 text-[10px] text-white/60">Demo karta — haqiqiy to'lov olinmaydi.</p>
        </div>
      </motion.div>
    </div>
  );
}
