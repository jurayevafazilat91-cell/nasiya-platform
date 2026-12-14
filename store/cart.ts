"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CartLine = {
  key: string;
  productId: string;
  slug: string;
  name: string;
  image: string;
  price: number; // display only, server recomputes at checkout
  stock: number;
  quantity: number;
  color?: string;
  size?: string;
};

export const lineKey = (id: string, color?: string, size?: string) => [id, color ?? "", size ?? ""].join("|");
const clamp = (n: number, max: number) => Math.max(1, Math.min(n, Math.max(1, max)));

export function addLine(lines: CartLine[], item: Omit<CartLine, "key" | "quantity">, qty: number): CartLine[] {
  const key = lineKey(item.productId, item.color, item.size);
  const existing = lines.find((l) => l.key === key);
  if (existing) return lines.map((l) => (l.key === key ? { ...l, ...item, quantity: clamp(l.quantity + qty, item.stock) } : l));
  return [...lines, { ...item, key, quantity: clamp(qty, item.stock) }];
}

export function setLineQty(lines: CartLine[], key: string, qty: number): CartLine[] {
  return lines.map((l) => (l.key === key ? { ...l, quantity: clamp(qty, l.stock) } : l));
}

type CartState = {
  lines: CartLine[];
  open: boolean;
  coupon: string | null;
  add: (item: Omit<CartLine, "key" | "quantity">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  setOpen: (open: boolean) => void;
  setCoupon: (code: string | null) => void;
};

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      open: false,
      coupon: null,
      add: (item, qty = 1) => set((s) => ({ lines: addLine(s.lines, item, qty) })),
      setQty: (key, qty) => set((s) => ({ lines: setLineQty(s.lines, key, qty) })),
      remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
      clear: () => set({ lines: [], coupon: null }),
      setOpen: (open) => set({ open }),
      setCoupon: (coupon) => set({ coupon }),
    }),
    {
      name: "bozor-cart",
      skipHydration: true, // rehydrated in <Providers> after mount to avoid SSR mismatch
      partialize: (s) => ({ lines: s.lines, coupon: s.coupon }),
    },
  ),
);

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartSubtotal = (lines: CartLine[]) => lines.reduce((n, l) => n + l.price * l.quantity, 0);
