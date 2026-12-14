import { Suspense } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CartDrawer } from "@/components/CartDrawer";
import { CommandSearch } from "@/components/CommandSearch";
import { AccountButton } from "@/components/AccountButton";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-cobalt focus:px-4 focus:py-2 focus:text-on-cobalt">
        Asosiy qismga o'tish
      </a>
      <Header account={<AccountButton />} />
      <main id="main" className="min-h-svh flex-1">{/* keeps the footer below the fold while sections stream in (no layout shift) */}{children}</main>
      <Footer />
      <Suspense>
        <CartDrawer />
        <CommandSearch />
      </Suspense>
    </>
  );
}
