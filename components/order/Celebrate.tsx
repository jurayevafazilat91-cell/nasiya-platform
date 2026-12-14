"use client";
import { motion, useReducedMotion } from "motion/react";

const COLORS = ["var(--cobalt)", "var(--saffron)", "var(--feruza)", "var(--anor)"];

/** Confetti of small ikat diamonds bursting from the top centre. Plays once. */
export function Celebrate() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  const pieces = Array.from({ length: 44 }, (_, i) => {
    const a = (i / 44) * Math.PI * 2 + (i % 3) * 0.3;
    const r = 180 + ((i * 53) % 220);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.7 + 260, rot: (i * 97) % 360, c: COLORS[i % 4], s: 8 + (i % 4) * 3, d: (i % 7) * 0.03 };
  });
  return (
    <div className="pointer-events-none fixed inset-x-0 top-24 z-50 flex justify-center" aria-hidden>
      {pieces.map((p, i) => (
        <motion.span
          key={i}
          className="absolute"
          style={{ width: p.s, height: p.s, background: p.c, clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)" }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.4 }}
          animate={{ x: p.x, y: [0, p.y * 0.3 - 120, p.y], opacity: [1, 1, 0], rotate: p.rot + 360, scale: 1 }}
          transition={{ duration: 1.8, delay: p.d, ease: [0.2, 0.7, 0.3, 1] }}
        />
      ))}
    </div>
  );
}
