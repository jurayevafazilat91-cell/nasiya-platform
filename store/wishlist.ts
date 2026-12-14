"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

type WishlistState = {
  ids: string[];
  toggle: (id: string) => boolean;
  has: (id: string) => boolean;
};

export const useWishlist = create<WishlistState>()(
  persist(
    (set, get) => ({
      ids: [],
      toggle: (id) => {
        const on = !get().ids.includes(id);
        set({ ids: on ? [id, ...get().ids] : get().ids.filter((x) => x !== id) });
        return on;
      },
      has: (id) => get().ids.includes(id),
    }),
    { name: "bozor-wishlist", skipHydration: true, partialize: (s) => ({ ids: s.ids }) },
  ),
);
