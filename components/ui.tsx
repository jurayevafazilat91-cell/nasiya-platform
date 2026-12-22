import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { initials } from "@/lib/dashboard";

// Presentational building blocks of the dark violet look. Server-safe; motion lives in
// components/motion.tsx, surfaces (.card, .btn, .field…) in app/globals.css.

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={`card scroll-mt-4 p-5 ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[17px] font-normal leading-snug text-soft">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-dim">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export type Tone = "violet" | "green" | "amber" | "blue" | "pink" | "gray";

const TONES: Record<Tone, string> = {
  violet: "bg-brand-500/20 text-brand-200",
  green: "bg-up/12 text-up",
  amber: "bg-warn/12 text-warn",
  blue: "bg-brand-400/15 text-brand-300",
  pink: "bg-down/12 text-down",
  gray: "bg-white/[0.06] text-dim",
};

export const DOTS: Record<Tone, string> = {
  violet: "bg-brand-300",
  green: "bg-up",
  amber: "bg-warn",
  blue: "bg-brand-400",
  pink: "bg-down",
  gray: "bg-faint",
};

export function Badge({ tone, dot = false, children }: { tone: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${TONES[tone]}`}>
      {dot && <span aria-hidden className={`size-1.5 rounded-full ${DOTS[tone]}`} />}
      {children}
    </span>
  );
}

const AVATAR_SIZES = { sm: "size-8 text-xs", md: "size-9 text-sm", lg: "size-16 text-xl" };

export function Avatar({ name, size = "md" }: { name: string; size?: keyof typeof AVATAR_SIZES }) {
  return (
    <span aria-hidden className={`card-inner grid shrink-0 place-items-center rounded-full! font-medium text-soft ${AVATAR_SIZES[size]}`}>
      {initials(name)}
    </span>
  );
}

// Use inside a <dl>.
export function InfoTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-inset px-4 py-3">
      <dt className="text-xs text-dim">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium">{children}</dd>
    </div>
  );
}

// A small icon button with its name below ("All Activity" in the shot).
export function ActionTile({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <Link href={href} className="group flex flex-col items-center gap-2 text-center text-xs text-dim transition-colors hover:text-white">
      <span className="btn size-11 p-0 group-hover:brightness-150 group-active:[transform:scale(0.97)] motion-reduce:group-active:[transform:none] [&>svg]:size-[18px]">{icon}</span>
      <span className="leading-tight">{label}</span>
    </Link>
  );
}

export function ArrowLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} title={label} className="btn group size-9 shrink-0 p-0">
      <ArrowUpRight aria-hidden className="size-4 transition-transform duration-200 ease-(--ease-out) motion-safe:group-hover:rotate-45" />
    </Link>
  );
}

// Shared table look: quiet header row, airy rows, horizontal scroll on small screens.
export const table = {
  // `relative` keeps absolutely positioned descendants (sr-only labels) inside the scroller.
  wrap: "relative -mx-2 overflow-x-auto overflow-y-hidden px-2",
  table: "w-full min-w-[640px] border-separate border-spacing-0 text-left text-sm",
  th: "bg-inset px-3 py-2.5 text-xs font-normal text-dim first:rounded-l-lg last:rounded-r-lg",
  td: "border-b border-line px-3 py-3 align-middle",
  row: "transition-colors duration-150 hover:bg-inset [&:last-child>td]:border-0",
};
