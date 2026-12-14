import type { Metadata } from "next";
import { CartView } from "@/components/CartView";

export const metadata: Metadata = { title: "Savat" };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <p className="eyebrow mb-2">Xarid</p>
      <h1 className="mb-8 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Savat</h1>
      <CartView />
    </div>
  );
}
