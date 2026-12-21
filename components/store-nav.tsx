"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SPRING } from "@/components/motion";

const pill =
  "relative flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-150";

// Store section links on the dark bar; the layout passes only those the member may open. The
// active pill slides between sections.
export function StoreNav({ label, links }: { label: string; links: { href: string; label: string }[] }) {
  const pathname = usePathname();
  // The deepest matching section wins (Settings and Settings › Staff both match /settings/staff).
  // The first link is the store overview: active only on its own page.
  const current = links
    .filter((l, i) => (i === 0 ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={label} className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:pb-0">
      <ul className="flex w-max gap-1 lg:w-auto lg:flex-wrap">
        {links.map((link) => {
          const active = link.href === current;
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`${pill} text-white/60 hover:text-white aria-[current=page]:text-white`}
              >
                {active && <motion.span layoutId="store-nav-pill" transition={SPRING} className="absolute inset-0 rounded-full bg-ink-800 ring-1 ring-white/10" />}
                <span className="relative">{link.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Filter chips inside a PageHero (links, so filtering works without JavaScript too).
export function FilterChips({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; count?: number; dot?: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.active ? "page" : undefined}
              className={`${pill} pressable bg-ink-800 text-white/75 hover:text-white aria-[current=page]:text-ink-950`}
            >
              {item.active && <motion.span layoutId="filter-chip" transition={SPRING} className="absolute inset-0 rounded-full bg-white" />}
              <span className="relative flex items-center gap-2">
                {item.dot && <span aria-hidden className={`size-1.5 rounded-full ${item.dot}`} />}
                {item.label}
                {item.count !== undefined && <span className="tabular-nums opacity-60">{item.count}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
