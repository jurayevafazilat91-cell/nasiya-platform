"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { LayoutDashboard, Package, ReceiptText, TicketPercent, Users } from "lucide-react";
import { cn } from "@/lib/cn";

const items = [
  { href: "/admin", label: "Boshqaruv", icon: LayoutDashboard },
  { href: "/admin/products", label: "Mahsulotlar", icon: Package },
  { href: "/admin/orders", label: "Buyurtmalar", icon: ReceiptText },
  { href: "/admin/coupons", label: "Promokodlar", icon: TicketPercent },
  { href: "/admin/users", label: "Mijozlar", icon: Users },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin bo'limlari" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("relative flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors", active ? "text-cobalt" : "text-muted hover:text-ink")}>
            {active && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-xl bg-cobalt-soft" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <Icon className="relative size-4" />
            <span className="relative">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
