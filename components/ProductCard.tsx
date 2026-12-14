import Image from "next/image";
import Link from "next/link";
import type { ProductDTO } from "@/lib/products";
import { discountPercent } from "@/lib/money";
import { Price } from "./Price";
import { Stars } from "./Stars";
import { WishlistButton } from "./WishlistButton";
import { AddToCartButton } from "./AddToCartButton";

export function ProductCard({ p, priority }: { p: ProductDTO; priority?: boolean }) {
  const off = discountPercent(p.price, p.oldPrice);
  return (
    <article data-product-card className="group relative flex flex-col">
      <Link href={`/product/${p.slug}`} className="relative block aspect-[4/5] overflow-hidden rounded-3xl bg-surface-2">
        <Image
          src={p.images[0]}
          alt={p.name}
          fill
          priority={priority}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          className="object-cover transition-transform duration-700 ease-[var(--ease-out-quint)] group-hover:scale-[1.06]"
        />
        {p.images[1] && (
          <Image
            src={p.images[1]}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, 50vw"
            className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          />
        )}
        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          {off > 0 && <span className="rounded-full bg-anor px-2.5 py-1 font-mono text-xs font-semibold text-on-anor">−{off}%</span>}
          {p.stock === 0 && <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-bg">Tugagan</span>}
          {p.stock > 0 && p.stock <= 5 && <span className="rounded-full bg-saffron px-2.5 py-1 text-xs font-semibold text-[#12162b]">{p.stock} ta qoldi</span>}
        </div>
      </Link>
      <WishlistButton id={p.id} name={p.name} className="absolute right-3 top-3" />
      <div className="mt-3 flex items-start justify-between gap-3 px-1">
        <div className="min-w-0">
          <p className="eyebrow !text-[10px]">{p.brand}</p>
          <Link href={`/product/${p.slug}`} className="mt-0.5 line-clamp-2 text-[15px] font-medium leading-snug hover:text-cobalt">
            {p.name}
          </Link>
          {p.reviewCount > 0 && <Stars value={p.rating} count={p.reviewCount} className="mt-1" />}
          <div className="mt-1.5">
            <Price price={p.price} oldPrice={p.oldPrice} />
          </div>
        </div>
        <AddToCartButton
          compact
          product={{ id: p.id, slug: p.slug, name: p.name, image: p.images[0], price: p.price, stock: p.stock }}
          color={p.colors[0]}
          size={p.sizes[0]}
          className="mt-1 shrink-0 translate-y-1 opacity-90 transition-all group-hover:translate-y-0 group-hover:opacity-100"
        />
      </div>
    </article>
  );
}
