"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

const units = [
  ["kun", 86400],
  ["soat", 3600],
  ["daqiqa", 60],
  ["soniya", 1],
] as const;

export function Countdown({ to }: { to: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const end = new Date(to).getTime();
    const tick = () => setLeft(Math.max(0, Math.floor((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [to]);

  return (
    <div className="flex gap-2" role="timer" aria-live="off">
      {units.map(([label, s], i) => {
        const v = left === null ? null : Math.floor((i === 0 ? left : left % units[i - 1][1]) / s);
        return (
          <div key={label} className="min-w-14 rounded-2xl bg-surface px-2 py-1.5 text-center">
            <div className="relative h-7 overflow-hidden font-mono text-xl font-semibold tabular">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={v ?? "x"}
                  className="block"
                  initial={{ y: "-100%", opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: "100%", opacity: 0 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                >
                  {v === null ? "--" : String(v).padStart(2, "0")}
                </motion.span>
              </AnimatePresence>
            </div>
            <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
          </div>
        );
      })}
    </div>
  );
}
