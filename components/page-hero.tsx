import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion";

// Head of a page: title, breadcrumb, badge, actions and an optional row (chips, filters). Inside a
// store it moves up beside the top bar's search and bell, as "Overview" does in the shot.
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
    <div className="mb-5">
      <Reveal className="flex min-h-9 flex-wrap items-center gap-3 lg:in-[.store]:-mt-13 lg:in-[.store]:max-w-[calc(100%-29rem)]">
        <h1 className="text-[22px] font-medium leading-tight text-balance">{title}</h1>
        {badge}
      </Reveal>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 not-empty:mt-3">
        {(breadcrumb || lead) && (
          <div className="min-w-0 max-w-3xl">
            {breadcrumb && (
              <nav aria-label={t("breadcrumb")}>
                <ol className="flex flex-wrap items-center gap-1 text-sm text-dim">
                  {breadcrumb.map((b) => (
                    <li key={b.href} className="flex items-center gap-1">
                      <Link href={b.href} className="rounded transition-colors hover:text-white">
                        {b.label}
                      </Link>
                      <ChevronRight aria-hidden className="size-3.5" />
                    </li>
                  ))}
                  <li aria-current="page" className="text-soft">
                    {title}
                  </li>
                </ol>
              </nav>
            )}
            {lead && <p className="text-sm text-dim text-pretty">{lead}</p>}
          </div>
        )}
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

// Violet "＋ New …" action.
export function HeroButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="btn-violet">
      <Plus aria-hidden className="size-4" />
      {children}
    </Link>
  );
}

// ‹ › stepping between records; a missing neighbour shows a dimmed, inert button.
export function StepLinks({ prev, next, labels }: { prev?: string; next?: string; labels: { prev: string; next: string } }) {
  const step = (href: string | undefined, label: string, icon: ReactNode) =>
    href ? (
      <Link href={href} aria-label={label} title={label} className="btn size-9 p-0">
        {icon}
      </Link>
    ) : (
      <span aria-hidden className="btn pointer-events-none size-9 p-0 opacity-30">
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
