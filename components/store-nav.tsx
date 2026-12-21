"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Store section links; the layout passes only those the member may open.
export function StoreNav({ label, links }: { label: string; links: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto border-b border-stone-200 pb-px text-sm">
      {links.map((link, i) => {
        // The first link is the store overview: active only on its own page.
        const active = i === 0 ? pathname === link.href : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className="whitespace-nowrap rounded-t-md px-3 py-2 text-stone-600 hover:text-stone-900 aria-[current=page]:border-b-2 aria-[current=page]:border-brand-700 aria-[current=page]:font-medium aria-[current=page]:text-stone-900"
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
