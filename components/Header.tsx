import Link from "next/link";
import { Suspense } from "react";
import { User } from "lucide-react";
import { getCategories } from "@/lib/queries";
import { Logo } from "./Logo";
import { Ikat } from "./Ikat";
import { ThemeToggle } from "./ThemeToggle";
import { CartButton } from "./CartButton";
import { WishlistLink } from "./WishlistLink";
import { MobileMenu } from "./MobileMenu";
import { HeaderShell } from "./HeaderShell";
import { SearchTrigger } from "./SearchTrigger";

export async function Header({ account }: { account?: React.ReactNode }) {
  const categories = await getCategories();
  return (
    <HeaderShell>
      <Ikat size="sm" className="relative h-2" />
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <MobileMenu categories={categories.map(({ slug, name }) => ({ slug, name }))} />
        <Logo />
        <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="Kategoriyalar">
          <Link href="/catalog" className="rounded-full px-3 py-2 text-sm font-medium hover:bg-surface-2">Katalog</Link>
          {categories.slice(0, 5).map((c) => (
            <Link key={c.slug} href={`/catalog?category=${c.slug}`} className="rounded-full px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-ink">
              {c.name}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <SearchTrigger />
          <WishlistLink />
          <CartButton />
          <Suspense fallback={<span className="icon-btn"><User className="size-5" /></span>}>{account}</Suspense>
          <ThemeToggle />
        </div>
      </div>
    </HeaderShell>
  );
}

