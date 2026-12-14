"use client";
import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CornerDownLeft, LayoutGrid, Loader2, Search } from "lucide-react";
import { quickSearch } from "@/app/actions/shop";
import { formatSum } from "@/lib/money";
import { cn } from "@/lib/cn";

type Result = Awaited<ReturnType<typeof quickSearch>>;
const POPULAR = ["Quloqchin", "Krossovka", "Atir", "Noutbuk", "Sumka"];

export function CommandSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Result>({ products: [], categories: [] });
  const [active, setActive] = useState(0);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = (e: Event) => {
      e.preventDefault(); // tells SearchTrigger the palette handled it
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-search", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-search", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => input.current?.focus(), 30);
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (!q.trim()) return;
    const t = setTimeout(() => start(async () => { setRes(await quickSearch(q)); setActive(0); }), 180);
    return () => clearTimeout(t);
  }, [q]);

  const shown = q.trim() ? res : { products: [], categories: [] };
  const items = [
    ...shown.categories.map((c) => ({ key: `c-${c.slug}`, href: `/catalog?category=${c.slug}` })),
    ...shown.products.map((p) => ({ key: p.id, href: `/product/${p.slug}` })),
  ];
  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (items[active]) go(items[active].href);
      else if (q.trim()) go(`/catalog?q=${encodeURIComponent(q.trim())}`);
    }
  }

  let i = -1;
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Qidiruv">
          <motion.div className="absolute inset-0 bg-[#0b0e1a]/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div
            className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl"
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ type: "spring", stiffness: 500, damping: 35 }}
            onKeyDown={onKeyDown}
          >
            <div className="flex items-center gap-3 border-b border-line px-5">
              {pending ? <Loader2 className="size-5 animate-spin text-muted" /> : <Search className="size-5 text-muted" />}
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Mahsulot, brend yoki kategoriya…"
                className="h-16 flex-1 bg-transparent text-lg outline-none placeholder:text-muted focus-visible:outline-none"
                role="combobox"
                aria-expanded={items.length > 0}
                aria-controls="search-results"
                aria-activedescendant={items[active] ? `sr-${items[active].key}` : undefined}
              />
              <kbd className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">ESC</kbd>
            </div>
            <div id="search-results" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
              {!q.trim() && (
                <div className="p-3">
                  <p className="eyebrow mb-3">Ko'p qidiriladi</p>
                  <div className="flex flex-wrap gap-2">
                    {POPULAR.map((p) => (
                      <button key={p} onClick={() => setQ(p)} className="rounded-full bg-surface-2 px-3 py-1.5 text-sm hover:bg-line">{p}</button>
                    ))}
                  </div>
                </div>
              )}
              {shown.categories.map((c) => {
                i++;
                const idx = i;
                return (
                  <button key={c.slug} id={`sr-c-${c.slug}`} role="option" aria-selected={active === idx} onMouseEnter={() => setActive(idx)} onClick={() => go(`/catalog?category=${c.slug}`)}
                    className={cn("flex w-full items-center gap-3 rounded-2xl p-3 text-left", active === idx && "bg-surface-2")}>
                    <span className="grid size-11 place-items-center rounded-xl bg-cobalt-soft text-cobalt"><LayoutGrid className="size-5" /></span>
                    <span className="flex-1 font-medium">{c.name}</span>
                    <span className="text-xs text-muted">Kategoriya</span>
                  </button>
                );
              })}
              {shown.products.map((p) => {
                i++;
                const idx = i;
                return (
                  <motion.button
                    key={p.id}
                    id={`sr-${p.id}`}
                    role="option"
                    aria-selected={active === idx}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => go(`/product/${p.slug}`)}
                    className={cn("flex w-full items-center gap-3 rounded-2xl p-3 text-left", active === idx && "bg-surface-2")}
                  >
                    <span className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-surface-2"><Image src={p.image} alt="" fill sizes="44px" className="object-cover" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="text-xs text-muted">{p.brand}</span>
                    </span>
                    <span className="font-mono text-sm tabular">{formatSum(p.price)}</span>
                  </motion.button>
                );
              })}
              {q.trim() && (
                <button
                  onClick={() => go(`/catalog?q=${encodeURIComponent(q.trim())}`)}
                  onMouseEnter={() => setActive(items.length)}
                  className={cn("flex w-full items-center gap-3 rounded-2xl p-3 text-left text-sm text-cobalt", active === items.length && "bg-surface-2")}
                >
                  <ArrowRight className="size-4" /> «{q.trim()}» bo'yicha barcha natijalar
                  <CornerDownLeft className="ml-auto size-4 text-muted" />
                </button>
              )}
              {q.trim() && !pending && items.length === 0 && <p className="px-3 pb-2 pt-1 text-sm text-muted">Mos mahsulot topilmadi.</p>}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
