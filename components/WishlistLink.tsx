"use client";
import Link from "next/link";
import { Heart } from "lucide-react";
import { useWishlist } from "@/store/wishlist";
import { useWishlistReady } from "@/store/hydration";

export function WishlistLink() {
  const ready = useWishlistReady();
  const n = useWishlist((s) => s.ids.length) * Number(ready);
  return (
    <Link href="/wishlist" className="icon-btn hidden sm:grid" aria-label={`Sevimlilar, ${n} ta`}>
      <Heart className="size-5" />
      {n > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-anor" />}
    </Link>
  );
}
