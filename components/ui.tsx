import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CountUp } from "@/components/motion";
import { initials } from "@/lib/dashboard";

// Presentational building blocks of the "Integrate" look. Server-safe; motion lives in
// components/motion.tsx.

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={`scroll-mt-4 rounded-2xl bg-white p-5 shadow-card sm:p-6 ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[15px] font-bold leading-snug">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export type Tone = "violet" | "green" | "amber" | "blue" | "pink" | "gray";

const TONES: Record<Tone, string> = {
  violet: "bg-brand-50 text-brand-700",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  blue: "bg-sky-50 text-sky-700",
  pink: "bg-rose-50 text-rose-600",
  gray: "bg-slate-100 text-slate-600",
};

export const DOTS: Record<Tone, string> = {
  violet: "bg-brand-500",
  green: "bg-emerald-500",
  amber: "bg-amber-400",
  blue: "bg-sky-500",
  pink: "bg-rose-500",
  gray: "bg-slate-400",
};

export function Badge({ tone, dot = false, children }: { tone: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${TONES[tone]}`}>
      {dot && <span aria-hidden className={`size-1.5 rounded-full ${DOTS[tone]}`} />}
      {children}
    </span>
  );
}

const AVATARS = [
  "bg-brand-100 text-brand-700",
  "bg-amber-100 text-amber-800",
  "bg-emerald-100 text-emerald-800",
  "bg-sky-100 text-sky-800",
  "bg-rose-100 text-rose-700",
];
const AVATAR_SIZES = { sm: "size-8 text-xs", md: "size-9 text-sm", lg: "size-16 text-xl" };

// Initials on a colour picked from the name, so the same person always looks the same.
export function Avatar({ name, size = "md" }: { name: string; size?: keyof typeof AVATAR_SIZES }) {
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-bold ${AVATAR_SIZES[size]} ${AVATARS[hash % AVATARS.length]}`}>
      {initials(name)}
    </span>
  );
}

// Use inside a <dl>.
export function InfoTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted px-4 py-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-bold">{children}</dd>
    </div>
  );
}

// The big square shortcuts ("Check in" / "Check out" in the reference). Labels are large text,
// so white on green-600 meets contrast.
export function ActionTile({ href, label, icon, tone }: { href: string; label: string; icon: ReactNode; tone: "green" | "dark" }) {
  return (
    <Link
      href={href}
      className={`group pressable flex h-full min-h-36 flex-col items-center justify-center gap-3 rounded-2xl p-4 text-center text-[19px] font-bold leading-tight text-white shadow-card ${
        tone === "green" ? "bg-green-600 hover:bg-green-700" : "bg-ink-950 hover:bg-ink-800"
      }`}
    >
      <span className="grid size-11 place-items-center rounded-full bg-white/15 transition-transform duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:scale-105">
        {icon}
      </span>
      {label}
    </Link>
  );
}

// Square ↗ button: fills black and turns on hover.
export function ArrowLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="group pressable grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-ink-950 hover:border-ink-950 hover:bg-ink-950 hover:text-white"
    >
      <ArrowUpRight aria-hidden className="size-4 transition-transform duration-200 ease-(--ease-out) group-hover:rotate-45" />
    </Link>
  );
}

export function KpiCard({ title, caption, value, suffix }: { title: string; caption: string; value: number; suffix?: string }) {
  return (
    <Card className="flex h-full min-h-36 flex-col justify-between gap-5 transition-shadow duration-300 hover:shadow-lift">
      <div>
        <h2 className="text-[15px] font-bold leading-snug">{title}</h2>
        <p className="mt-0.5 text-xs text-slate-500">{caption}</p>
      </div>
      <p className="text-[40px] font-extrabold leading-none tracking-tight">
        <CountUp value={value} />
        {suffix && <span className="ml-1 text-xl font-bold text-slate-400">{suffix}</span>}
      </p>
    </Card>
  );
}

// Shared table look: grey rounded header row, airy rows, horizontal scroll on small screens.
export const table = {
  // `relative` keeps absolutely positioned descendants (sr-only labels) inside the scroller.
  wrap: "relative -mx-2 overflow-x-auto overflow-y-hidden px-2",
  table: "w-full min-w-[640px] border-separate border-spacing-0 text-left text-sm",
  th: "bg-muted px-3 py-2.5 text-xs font-semibold text-slate-500 first:rounded-l-xl last:rounded-r-xl",
  td: "border-b border-slate-100 px-3 py-3 align-middle",
  row: "transition-colors duration-150 hover:bg-muted/60 [&:last-child>td]:border-0",
};
