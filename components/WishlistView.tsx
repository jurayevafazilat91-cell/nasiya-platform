"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { useWishlist } from "@/store/wishlist";
import { getWishlistProducts } from "@/app/actions/shop";
import type { ProductDTO } from "@/lib/products";
import { ProductCard } from "./ProductCard";
import { ProductGridSkeleton } from "./ProductGrid";

export function WishlistView() {
  const ids = useWishlist((s) => s.ids);
  const [hydrated, setHydrated] = useState(() => useWishlist.persist?.hasHydrated() ?? false);
  const [products, setProducts] = useState<ProductDTO[] | null>(null);

  useEffect(() => useWishlist.persist.onFinishHydration(() => setHydrated(true)), []);
  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    getWishlistProducts(ids).then((p) => live && setProducts(p));
    return () => { live = false; };
  }, [ids, hydrated]);

  if (!products) return <ProductGridSkeleton n={4} />;
  // Items un-hearted on this page drop out immediately, before the refetch lands.
  const shown = products.filter((p) => ids.includes(p.id));
  if (!shown.length)
    return (
      <div className="flex flex-col items-center gap-4 rounded-[2rem] bg-surface py-24 text-center">
        <div className="grid size-20 place-items-center rounded-full bg-anor/10 text-anor"><Heart className="size-9" /></div>
        <p className="font-display text-xl">Sevimlilar ro'yxati bo'sh</p>
        <p className="text-muted">Mahsulot kartasidagi yurakchani bosing — u shu yerda saqlanadi.</p>
        <Link href="/catalog" className="btn-primary">Katalogga o'tish</Link>
      </div>
    );
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
      {shown.map((p) => <ProductCard key={p.id} p={p} />)}
    </div>
  );
}
