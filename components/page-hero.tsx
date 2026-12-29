import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion";

// Head of a page: title, breadcrumb, badge, actions and an optional row (chips, filters). Inside a
// store it moves up beside the top bar's search, as "Overview" does in the shot.
export async function PageHero({
  title,
  breadcrumb,
  badge,
  actions,
  children,
  lead,
  leadBesideActions = false,
}: {
  title: string;
  breadcrumb?: { href: string; label: string }[];
  badge?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  lead?: string;
  // On a phone, wrap the lead inside its own column instead of moving the actions below it.
  leadBesideActions?: boolean;
}) {
  const t = await getTranslations("common");
  return (
    <div className="mb-5">
      <Reveal className="flex min-h-9 flex-wrap items-center gap-3 lg:in-[.store]:-mt-13 lg:in-[.store]:max-w-[calc(100%-22rem)]">
        <h1 className="text-[22px] font-medium leading-tight text-balance">{title}</h1>
        {badge}
      </Reveal>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 not-empty:mt-3">
        {(breadcrumb || lead) && (
          <div className={`min-w-0 max-w-3xl ${leadBesideActions ? "max-sm:flex-1" : ""}`}>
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
        {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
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

