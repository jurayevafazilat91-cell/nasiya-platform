"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { formatNumber, formatSum } from "@/lib/money";

type Day = { label: string; total: number; count: number };

export function RevenueChart({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.total), 1);
  const nice = Math.ceil(max / 1_000_000) * 1_000_000 || 1;
  const active = hover ?? days.length - 1;

  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{days[active].label}</p>
          <p className="font-mono text-2xl font-semibold tabular">{formatSum(days[active].total)}</p>
        </div>
        <p className="text-sm text-muted"><span className="font-mono tabular text-ink">{days[active].count}</span> ta buyurtma</p>
      </div>
      <div className="relative h-56">
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${f * 100}%` }}>
            <span className="w-10 text-right font-mono text-[10px] text-muted">{formatNumber((nice * f) / 1_000_000)}M</span>
            <span className="h-px flex-1 bg-line" />
          </div>
        ))}
        <div className="absolute inset-y-0 left-12 right-0 flex items-end gap-1.5" onMouseLeave={() => setHover(null)}>
          {days.map((d, i) => (
            <button
              key={i}
              className="group relative flex h-full flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              aria-label={`${d.label}: ${formatSum(d.total)}`}
            >
              <motion.span
                className={`w-full origin-bottom rounded-t-md ${i === active ? "bg-cobalt" : "bg-cobalt/35 group-hover:bg-cobalt/60"}`}
                style={{ height: `${(d.total / nice) * 100}%`, minHeight: d.total ? 3 : 0 }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: i * 0.03, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="ml-12 mt-2 flex justify-between font-mono text-[10px] text-muted">
        <span>{days[0].label}</span>
        <span>{days[days.length - 1].label}</span>
      </div>
    </div>
  );
}
