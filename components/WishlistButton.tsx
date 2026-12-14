"use client";
import { Heart } from "lucide-react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { useWishlist } from "@/store/wishlist";
import { useWishlistReady } from "@/store/hydration";
import { cn } from "@/lib/cn";

export function WishlistButton({ id, name, className }: { id: string; name: string; className?: string }) {
  const ready = useWishlistReady();
  const on = useWishlist((s) => s.ids.includes(id)) && ready;
  const toggle = useWishlist((s) => s.toggle);
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.8 }}
      onClick={(e) => {
        e.preventDefault();
        const added = toggle(id);
        toast(added ? `${name} sevimlilarga qo'shildi` : `${name} sevimlilardan olib tashlandi`);
      }}
      aria-pressed={on}
      aria-label={on ? "Sevimlilardan olib tashlash" : "Sevimlilarga qo'shish"}
      className={cn("grid size-10 place-items-center rounded-full bg-surface/90 backdrop-blur shadow-sm", className)}
    >
      <motion.span key={String(on)} initial={{ scale: on ? 0.4 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}>
        <Heart className={cn("size-5 transition-colors", on ? "fill-anor text-anor" : "text-ink")} />
      </motion.span>
    </motion.button>
  );
}
