"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Minus, Plus, Trash2, X, ShoppingBag } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCart, cartSubtotal } from "@/store/cart";
import { useCartReady } from "@/store/hydration";
import { refreshCart } from "@/store/refresh";
import { formatSum } from "@/lib/money";
import { FREE_SHIPPING_FROM } from "@/lib/pricing";

export function CartDrawer() {
  const { lines, open, setOpen, setQty, remove } = useCart();
  const pathname = usePathname();
  const subtotal = cartSubtotal(lines);
  const left = Math.max(0, FREE_SHIPPING_FROM - subtotal);

  useEffect(() => setOpen(false), [pathname, setOpen]);
  // Drawer lives in the shop layout, so this runs once per full page load.
  const ready = useCartReady();
  useEffect(() => {
    if (ready) refreshCart();
  }, [ready]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, setOpen]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Savat">
          <motion.div
            className="absolute inset-0 bg-[#0b0e1a]/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
          <motion.aside
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-surface shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
          >
            <header className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 className="font-display text-lg font-semibold">Savat</h2>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Yopish" autoFocus>
                <X className="size-5" />
              </button>
            </header>

            {lines.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
                <div className="grid size-20 place-items-center rounded-full bg-cobalt-soft text-cobalt">
                  <ShoppingBag className="size-9" />
                </div>
                <p className="font-display text-lg">Savat hozircha bo'sh</p>
                <p className="text-sm text-muted">Katalogni ko'zdan kechiring va yoqqanini qo'shing.</p>
                <Link href="/catalog" className="btn-primary">Katalogga o'tish</Link>
              </div>
            ) : (
              <>
                <div className="border-b border-line px-6 py-3">
                  <p className="text-sm">
                    {left > 0 ? (
                      <>Bepul yetkazishgacha yana <b className="font-mono tabular">{formatSum(left)}</b></>
                    ) : (
                      <span className="text-feruza font-medium">Yetkazib berish bepul</span>
                    )}
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <motion.div
                      className="h-full origin-left rounded-full bg-feruza"
                      animate={{ scaleX: Math.min(1, subtotal / FREE_SHIPPING_FROM) }}
                      transition={{ type: "spring", stiffness: 120, damping: 20 }}
                    />
                  </div>
                </div>
                <ul className="flex-1 overflow-y-auto px-6 py-2">
                  <AnimatePresence initial={false}>
                    {lines.map((l) => (
                      <motion.li
                        key={l.key}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="flex gap-4 border-b border-line py-4">
                          <Link href={`/product/${l.slug}`} className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-surface-2">
                            <Image src={l.image} alt={l.name} fill sizes="80px" className="object-cover" />
                          </Link>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <Link href={`/product/${l.slug}`} className="line-clamp-1 text-sm font-medium">{l.name}</Link>
                            {(l.color || l.size) && <p className="text-xs text-muted">{[l.color, l.size].filter(Boolean).join(" · ")}</p>}
                            <p className="mt-auto font-mono text-sm font-semibold tabular">{formatSum(l.price * l.quantity)}</p>
                          </div>
                          <div className="flex flex-col items-end justify-between">
                            <button className="text-muted hover:text-anor" onClick={() => remove(l.key)} aria-label={`${l.name}ni o'chirish`}>
                              <Trash2 className="size-4" />
                            </button>
                            <QtyStepper value={l.quantity} max={l.stock} onChange={(q) => setQty(l.key, q)} />
                          </div>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                <footer className="space-y-3 border-t border-line px-6 py-5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-muted">Jami</span>
                    <span className="font-mono text-xl font-semibold tabular">{formatSum(subtotal)}</span>
                  </div>
                  <Link href="/checkout" className="btn-primary h-12 w-full">Rasmiylashtirish</Link>
                  <Link href="/cart" className="btn-ghost w-full">Savatni ochish</Link>
                </footer>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function QtyStepper({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center rounded-full border border-line">
      <button className="grid size-8 place-items-center disabled:opacity-30" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="Kamaytirish">
        <Minus className="size-3.5" />
      </button>
      <span className="w-6 text-center font-mono text-sm tabular" aria-live="polite">{value}</span>
      <button className="grid size-8 place-items-center disabled:opacity-30" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Ko'paytirish">
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
