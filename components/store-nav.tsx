"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SPRING } from "@/components/motion";

export type NavGroup = { label: string; links: { href: string; label: string; icon: ReactNode }[] };

// Store sections, grouped as in the shot's sidebar; the layout passes only those the member may
// open. The active section sits in a lit box.
export function StoreNav({ label, groups }: { label: string; groups: NavGroup[] }) {
  const pathname = usePathname();
  // The deepest matching section wins (Settings and Settings › Staff both match /settings/staff).
  // The first link is the store overview: active only on its own page.
  const current = groups
    .flatMap((g) => g.links)
    .filter((l, i) => pathname === l.href || (i > 0 && pathname.startsWith(`${l.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label} className="space-y-5">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 text-[11px] tracking-wide text-faint uppercase">{group.label}</p>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={link.href === current ? "page" : undefined}
                  className="flex min-h-9 items-center gap-3 rounded-[9px] border border-transparent text-sm font-light text-dim transition-colors hover:text-white aria-[current=page]:card-inner aria-[current=page]:my-1 aria-[current=page]:rounded-[9px] aria-[current=page]:px-3.5 aria-[current=page]:font-normal aria-[current=page]:text-white [&>svg]:size-4 [&>svg]:shrink-0"
                >
                  {link.icon}
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

// Filter chips of a page head (links, so filtering works without JavaScript too).
export function FilterChips({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; count?: number; dot?: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.active ? "page" : undefined}
              className="relative flex items-center whitespace-nowrap rounded-[9px] px-3.5 py-2 text-sm text-dim transition-colors hover:text-white aria-[current=page]:text-white"
            >
              {item.active && <motion.span layoutId="filter-chip" transition={SPRING} className="card-inner absolute inset-0 rounded-[9px]!" />}
              <span className="relative flex items-center gap-2">
                {item.dot && <span aria-hidden className={`size-1.5 rounded-full ${item.dot}`} />}
                {item.label}
                {item.count !== undefined && <span className="text-faint tabular-nums">{item.count}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
