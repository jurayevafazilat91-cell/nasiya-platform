import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { getCategories, searchProducts } from "@/lib/queries";
import { parseCatalogParams, toQueryString } from "@/lib/catalog";
import { ProductGrid, ProductGridSkeleton } from "@/components/ProductGrid";
import { CatalogShell, Filters, SortSelect, ActiveChips } from "@/components/catalog/Filters";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Katalog" };

export default function CatalogPage({ searchParams }: PageProps<"/catalog">) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <Suspense fallback={<CatalogSkeleton />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Catalog({ searchParams }: { searchParams: PageProps<"/catalog">["searchParams"] }) {
  const f = parseCatalogParams(await searchParams);
  const [categories, result] = await Promise.all([getCategories(), searchProducts(f)]);
  const current = categories.find((c) => c.slug === f.category);
  const title = f.q ? `«${f.q}» bo'yicha` : current?.name ?? (f.sale ? "Chegirmalar" : "Barcha mahsulotlar");

  return (
    <CatalogShell filters={f}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-2">Katalog</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-muted"><span className="font-mono tabular">{result.total}</span> ta mahsulot</p>
        </div>
        <SortSelect />
      </div>
      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <Filters categories={categories.map(({ slug, name, count }) => ({ slug, name, count }))} priceRange={[...result.priceRange]} />
        <div data-results>
          <ActiveChips categoryName={current?.name} />
          {result.products.length ? (
            <>
              <ProductGrid key={toQueryString(f)} products={result.products} dense />
              {result.pages > 1 && <Pagination f={f} pages={result.pages} />}
            </>
          ) : (
            <div className="flex flex-col items-center gap-4 rounded-3xl border border-dashed border-line py-20 text-center">
              <SearchX className="size-10 text-muted" />
              <p className="font-display text-lg">Hech narsa topilmadi</p>
              <p className="max-w-sm text-sm text-muted">Filtrlarni kamaytirib ko'ring yoki boshqa so'z bilan qidiring.</p>
              <Link href="/catalog" className="btn-outline">Filtrlarni tozalash</Link>
            </div>
          )}
        </div>
      </div>
    </CatalogShell>
  );
}

function Pagination({ f, pages }: { f: ReturnType<typeof parseCatalogParams>; pages: number }) {
  return (
    <nav className="mt-14 flex justify-center gap-1.5" aria-label="Sahifalar">
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <Link
          key={n}
          href={`/catalog?${toQueryString({ ...f, page: n })}`}
          aria-current={n === f.page ? "page" : undefined}
          className={cn(
            "grid size-10 place-items-center rounded-full font-mono text-sm tabular transition-colors",
            n === f.page ? "bg-cobalt text-on-cobalt" : "hover:bg-surface-2",
          )}
        >
          {n}
        </Link>
      ))}
    </nav>
  );
}

function CatalogSkeleton() {
  return (
    <>
      <div className="mb-8">
        <div className="skeleton h-3 w-20 rounded-full" />
        <div className="skeleton mt-3 h-9 w-72 rounded-full" />
      </div>
      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <div className="skeleton hidden h-96 rounded-3xl lg:block" />
        <ProductGridSkeleton n={9} />
      </div>
    </>
  );
}
