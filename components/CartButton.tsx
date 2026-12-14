"use client";
import { ShoppingBag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCart, cartCount } from "@/store/cart";
import { useCartReady } from "@/store/hydration";

export function CartButton() {
  const ready = useCartReady();
  const count = useCart((s) => cartCount(s.lines)) * Number(ready);
  const setOpen = useCart((s) => s.setOpen);
  return (
    <button onClick={() => setOpen(true)} className="icon-btn" aria-label={`Savat, ${count} ta mahsulot`} data-cart-target>
      <ShoppingBag className="size-5" />
      <AnimatePresence>
        {count > 0 && (
          <motion.span
            key={count}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.4, opacity: 0 }}
            transition={{ type: "spring", stiffness: 600, damping: 20 }}
            className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-anor px-1 font-mono text-[11px] font-bold text-on-anor tabular"
          >
            {count}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}
