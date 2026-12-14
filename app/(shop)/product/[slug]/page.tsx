import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getAllSlugs, getProductBySlug, getRelated, getReviews } from "@/lib/queries";
import { Gallery } from "@/components/product/Gallery";
import { ProductInfo } from "@/components/product/ProductInfo";
import { ProductTabs } from "@/components/product/ProductTabs";
import { ReviewGate } from "@/components/product/ReviewGate";
import { Section } from "@/components/Section";
import { ProductGrid } from "@/components/ProductGrid";

export async function generateStaticParams() {
  return getAllSlugs();
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const p = await getProductBySlug((await params).slug);
  return p ? { title: p.name, description: p.description, openGraph: { images: [p.images[0]] } } : { title: "Topilmadi" };
}

export default function ProductPage({ params }: PageProps<"/product/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({ params }: { params: PageProps<"/product/[slug]">["params"] }) {
  const p = await getProductBySlug((await params).slug);
  if (!p) notFound();
  const [reviews, related] = await Promise.all([getReviews(p.id), getRelated(p.id, p.categoryId)]);

  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <nav className="mb-6 flex items-center gap-1 text-sm text-muted" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-ink">Bosh sahifa</Link>
          <ChevronRight className="size-3.5" />
          <Link href={`/catalog?category=${p.category!.slug}`} className="hover:text-ink">{p.category!.name}</Link>
          <ChevronRight className="size-3.5" />
          <span className="truncate text-ink">{p.name}</span>
        </nav>
        <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
          <Gallery images={p.images} name={p.name} />
          <ProductInfo p={p} />
        </div>
        <ProductTabs
          description={p.description}
          specs={p.specs}
          rating={p.rating}
          reviewForm={<Suspense fallback={null}><ReviewGate productId={p.id} slug={p.slug} /></Suspense>}
          reviews={reviews.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, name: r.user.name, date: r.createdAt.toISOString() }))}
        />
      </div>
      {related.length > 0 && (
        <Section eyebrow="Shu rastadan" title="O'xshash mahsulotlar">
          <ProductGrid products={related} />
        </Section>
      )}
    </>
  );
}

function ProductSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
      <div className="skeleton mb-6 h-4 w-64 rounded-full" />
      <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <div className="skeleton aspect-square rounded-[2rem]" />
        <div className="space-y-4">
          <div className="skeleton h-3 w-24 rounded-full" />
          <div className="skeleton h-10 w-4/5 rounded-full" />
          <div className="skeleton h-8 w-48 rounded-full" />
          <div className="skeleton h-32 rounded-3xl" />
          <div className="skeleton h-12 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}
