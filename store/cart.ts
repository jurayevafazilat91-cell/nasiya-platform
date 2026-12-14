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

type Fresh = { id: string; name: string; price: number; stock: number };

/** Refresh persisted lines with current server data; products no longer sold are dropped. */
export function syncLines(lines: CartLine[], fresh: Fresh[]): CartLine[] {
  let changed = false;
  const next = lines.flatMap((l) => {
    const p = fresh.find((f) => f.id === l.productId);
    if (!p) return (changed = true), [];
    const quantity = clamp(l.quantity, p.stock);
    if (p.name === l.name && p.price === l.price && p.stock === l.stock && quantity === l.quantity) return [l];
    changed = true;
    return [{ ...l, name: p.name, price: p.price, stock: p.stock, quantity }];
  });
  return changed ? next : lines;
}

type CartState = {
  lines: CartLine[];
  open: boolean;
  coupon: string | null;
  add: (item: Omit<CartLine, "key" | "quantity">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  sync: (fresh: Fresh[]) => void;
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
      sync: (fresh) => set((s) => ({ lines: syncLines(s.lines, fresh) })),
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
