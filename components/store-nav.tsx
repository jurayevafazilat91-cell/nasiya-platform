"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SPRING } from "@/components/motion";

export type NavLink = { href: string; label: string; icon: ReactNode };

// Store sections, the last one (settings) at the foot of the sidebar. The active one sits in a lit box.
export function StoreNav({ label, links }: { label: string; links: NavLink[] }) {
  const pathname = usePathname();
  // The first link is the dashboard: active only on its own page.
  const current = links.find((l, i) => pathname === l.href || (i > 0 && pathname.startsWith(`${l.href}/`)))?.href;
  return (
    <nav aria-label={label} className="flex flex-1 flex-col">
      <ul className="flex flex-1 flex-col">
        {links.map((link) => (
          <li key={link.href} className="lg:last:mt-auto">
            <Link
              href={link.href}
              aria-current={link.href === current ? "page" : undefined}
              className="flex min-h-11 items-center gap-3 rounded-[9px] border border-transparent text-base font-light text-dim transition-colors hover:text-white aria-[current=page]:card-inner aria-[current=page]:my-1 aria-[current=page]:rounded-[9px] aria-[current=page]:px-3.5 aria-[current=page]:font-normal aria-[current=page]:text-white lg:min-h-10 lg:text-[15px] [&>svg]:size-4.5 [&>svg]:shrink-0"
            >
              {link.icon}
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// Filter chips (links, so filtering works without JavaScript too), or the tabs of a page in one box. A page may
// have several groups: each highlight slides within its own, named by its label.
export function FilterChips({
  label,
  items,
  boxed = false,
}: {
  label: string;
  items: { href: string; label: string; icon?: ReactNode; active: boolean }[];
  boxed?: boolean;
}) {
  return (
    <nav aria-label={label} className={boxed ? "max-sm:w-full" : undefined}>
      <ul className={boxed ? "flex gap-1 rounded-xl border border-line bg-inset p-1" : "flex flex-wrap gap-1.5"}>
        {items.map((item) => (
          <li key={item.href} className={boxed ? "flex-auto" : undefined}>
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.active ? "page" : undefined}
              className={`press relative flex items-center justify-center text-sm whitespace-nowrap text-dim hover:text-white aria-[current=page]:text-white ${boxed ? "rounded-[9px] px-3 py-2 sm:px-3.5" : "rounded-full border border-line px-3.5 py-1.5 max-sm:py-2"}`}
            >
              {item.active && <motion.span layoutId={`chip-${label}`} transition={SPRING} className={boxed ? "card-inner absolute inset-0 rounded-[9px]!" : "absolute -inset-px rounded-full border border-brand-500 bg-brand-500/20"} />}
              <span className="relative flex items-center gap-2">
                {item.icon}
                {item.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
