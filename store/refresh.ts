"use client";
import { getWishlistProducts } from "@/app/actions/shop";
import { useCart } from "./cart";

/** Pull current price/stock/name for every cart line (the persisted copy may be days old). */
export async function refreshCart() {
  const ids = [...new Set(useCart.getState().lines.map((l) => l.productId))];
  if (ids.length) useCart.getState().sync(await getWishlistProducts(ids));
}
