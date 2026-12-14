import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Bozor" }, robots: { index: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="border-b border-line bg-surface lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-4 lg:py-6">
          <div className="flex items-center gap-2">
            <Logo />
            <span className="rounded-md bg-saffron px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#12162b]">admin</span>
          </div>
          <ThemeToggle />
        </div>
        <Suspense><AdminNav /></Suspense>
        <Link href="/" className="mx-5 mt-6 hidden items-center gap-2 text-sm text-muted hover:text-ink lg:flex">
          <ExternalLink className="size-4" /> Do'konni ochish
        </Link>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-8">
        <Suspense fallback={<div className="space-y-6"><div className="skeleton h-10 w-60 rounded-full" /><div className="skeleton h-96 rounded-3xl" /></div>}>
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </main>
    </div>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <div className="page-in">{children}</div>;
}
