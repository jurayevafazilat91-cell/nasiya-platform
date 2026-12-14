"use client";
import { ShoppingBag, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/store/cart";
import { flyToCart } from "@/lib/fly";
import { cn } from "@/lib/cn";

type Props = {
  product: { id: string; slug: string; name: string; image: string; price: number; stock: number };
  color?: string;
  size?: string;
  qty?: number;
  imageSelector?: string;
  compact?: boolean;
  className?: string;
};

export function AddToCartButton({ product, color, size, qty = 1, imageSelector, compact, className }: Props) {
  const add = useCart((s) => s.add);
  const [done, setDone] = useState(false);
  const out = product.stock <= 0;

  function onClick(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    add({ productId: product.id, slug: product.slug, name: product.name, image: product.image, price: product.price, stock: product.stock, color, size }, qty);
    const img = imageSelector
      ? document.querySelector<HTMLElement>(imageSelector)
      : e.currentTarget.closest("[data-product-card]")?.querySelector<HTMLElement>("img") ?? null;
    flyToCart(img);
    toast.success(`${product.name} savatga qo'shildi`, {
      action: { label: "Savat", onClick: () => useCart.getState().setOpen(true) },
    });
    setDone(true);
    setTimeout(() => setDone(false), 1400);
  }

  if (compact)
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={out}
        aria-label={out ? "Sotuvda yo'q" : "Savatga qo'shish"}
        className={cn("grid size-10 place-items-center rounded-full bg-cobalt text-on-cobalt shadow-lg transition-transform active:scale-90 disabled:bg-muted", className)}
      >
        {done ? <Check className="size-5" /> : <ShoppingBag className="size-5" />}
      </button>
    );

  return (
    <button type="button" onClick={onClick} disabled={out} className={cn("btn-primary h-12 px-6", className)}>
      {done ? <Check className="size-5" /> : <ShoppingBag className="size-5" />}
      {out ? "Sotuvda yo'q" : done ? "Qo'shildi" : "Savatga qo'shish"}
    </button>
  );
}
