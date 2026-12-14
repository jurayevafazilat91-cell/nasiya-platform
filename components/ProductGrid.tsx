import type { ProductDTO } from "@/lib/products";
import { ProductCard } from "./ProductCard";
import { Stagger } from "./Reveal";

export function ProductGrid({ products, dense }: { products: ProductDTO[]; dense?: boolean }) {
  return (
    <Stagger className={`grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 ${dense ? "" : "lg:grid-cols-4"}`}>
      {products.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </Stagger>
  );
}

export function ProductGridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: n }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[4/5] rounded-3xl" />
          <div className="skeleton mt-3 h-3 w-1/3 rounded-full" />
          <div className="skeleton mt-2 h-4 w-3/4 rounded-full" />
          <div className="skeleton mt-2 h-4 w-1/2 rounded-full" />
        </div>
      ))}
    </div>
  );
}
