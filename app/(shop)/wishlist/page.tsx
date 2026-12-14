import type { Metadata } from "next";
import { WishlistView } from "@/components/WishlistView";

export const metadata: Metadata = { title: "Sevimlilar" };

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <p className="eyebrow mb-2">Saqlanganlar</p>
      <h1 className="mb-8 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Sevimlilar</h1>
      <WishlistView />
    </div>
  );
}
