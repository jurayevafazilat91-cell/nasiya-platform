"use client";
import { useSyncExternalStore } from "react";
import { useCart } from "./cart";
import { useWishlist } from "./wishlist";

type Persisted = { persist: { onFinishHydration: (cb: () => void) => () => void; hasHydrated: () => boolean } };

/**
 * True once the persisted store has loaded from localStorage. Server and hydration render see `false`,
 * so markup matches even when a Suspense boundary hydrates after the store has loaded.
 */
function useHydratedStore(store: Persisted) {
  return useSyncExternalStore(
    (cb) => store.persist.onFinishHydration(cb),
    () => store.persist.hasHydrated(),
    () => false,
  );
}

export const useCartReady = () => useHydratedStore(useCart as unknown as Persisted);
export const useWishlistReady = () => useHydratedStore(useWishlist as unknown as Persisted);
