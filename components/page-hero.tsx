import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion";

// Lower half of the dark panel: title, breadcrumb, badge, actions and an optional row (chips,
// stats). Always follows a TopBar.
export async function PageHero({
  title,
  breadcrumb,
  badge,
  actions,
  children,
  lead,
}: {
  title: string;
  breadcrumb?: { href: string; label: string }[];
  badge?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  lead?: string;
}) {
  const t = await getTranslations("common");
  return (
    <div className="rounded-b-3xl bg-ink-950 px-4 pb-6 pt-6 text-white sm:px-6 sm:pb-7 sm:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <Reveal blur className="min-w-0 max-w-3xl">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-balance sm:text-[32px]">{title}</h1>
            {badge}
          </div>
          {breadcrumb && (
            <nav aria-label={t("breadcrumb")} className="mt-2">
              <ol className="flex flex-wrap items-center gap-1 text-sm text-white/60">
                {breadcrumb.map((b) => (
                  <li key={b.href} className="flex items-center gap-1">
                    <Link href={b.href} className="rounded transition-colors hover:text-white">
                      {b.label}
                    </Link>
                    <ChevronRight aria-hidden className="size-3.5" />
                  </li>
                ))}
                <li aria-current="page" className="text-white/90">
                  {title}
                </li>
              </ol>
            </nav>
          )}
          {lead && <p className="mt-2 text-sm text-white/60 text-pretty">{lead}</p>}
        </Reveal>
        {actions && (
          <Reveal delay={0.08} className="flex flex-wrap items-center gap-2">
            {actions}
          </Reveal>
        )}
      </div>
      {children && (
        <Reveal delay={0.14} className="mt-6">
          {children}
        </Reveal>
      )}
    </div>
  );
}

// Violet "＋ New …" action of the hero.
export function HeroButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="pressable inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-600/30 hover:bg-brand-700"
    >
      <Plus aria-hidden className="size-4" />
      {children}
    </Link>
  );
}

export function DateChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/80">
      <CalendarDays aria-hidden className="size-4" />
      {children}
    </span>
  );
}

// ‹ › stepping between records; a missing neighbour shows a dimmed, inert button.
export function StepLinks({ prev, next, labels }: { prev?: string; next?: string; labels: { prev: string; next: string } }) {
  const style = "pressable grid size-10 place-items-center rounded-xl border border-white/15 text-white hover:bg-white/10";
  const step = (href: string | undefined, label: string, icon: ReactNode) =>
    href ? (
      <Link href={href} aria-label={label} title={label} className={style}>
        {icon}
      </Link>
    ) : (
      <span aria-hidden className={`${style} pointer-events-none opacity-30`}>
        {icon}
      </span>
    );
  return (
    <div className="flex gap-2">
      {step(prev, labels.prev, <ChevronLeft aria-hidden className="size-4" />)}
      {step(next, labels.next, <ChevronRight aria-hidden className="size-4" />)}
    </div>
  );
}
