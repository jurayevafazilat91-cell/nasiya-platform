"use client";
import { createContext, use, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { SlidersHorizontal, Star, X } from "lucide-react";
import { SORTS, toQueryString, type CatalogFilters, type Sort } from "@/lib/catalog";
import { formatNumber } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useModal } from "../useModal";

type Ctx = { f: CatalogFilters; set: (patch: Partial<CatalogFilters>) => void; pending: boolean };
const FiltersCtx = createContext<Ctx | null>(null);
const useFilters = () => use(FiltersCtx)!;

export function CatalogShell({ filters, children }: { filters: CatalogFilters; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (patch: Partial<CatalogFilters>) => {
    const next = { ...filters, page: 1, ...patch };
    start(() => router.push(`/catalog${toQueryString(next) ? `?${toQueryString(next)}` : ""}`, { scroll: false }));
  };
  return (
    <FiltersCtx value={{ f: filters, set, pending }}>
      <div className={cn("transition-opacity duration-300 [&_[data-results]]:transition-opacity", pending && "[&_[data-results]]:opacity-50")} aria-busy={pending}>
        {children}
      </div>
    </FiltersCtx>
  );
}

export function SortSelect() {
  const { f, set } = useFilters();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Saralash:</span>
      <select
        value={f.sort}
        onChange={(e) => set({ sort: e.target.value as Sort })}
        className="h-10 cursor-pointer rounded-full border border-line bg-surface px-4 pr-8 text-sm font-medium"
      >
        {Object.entries(SORTS).map(([k, v]) => (
          <option key={k} value={k}>{v.label}</option>
        ))}
      </select>
    </label>
  );
}

type Cat = { slug: string; name: string; count: number };

export function Filters({ categories, priceRange }: { categories: Cat[]; priceRange: [number, number] }) {
  const [open, setOpen] = useState(false);
  const dialog = useModal(open, () => setOpen(false));
  return (
    <>
      <button className="btn-outline lg:hidden" onClick={() => setOpen(true)}>
        <SlidersHorizontal className="size-4" /> Filtrlar
      </button>
      <aside className="hidden lg:block">
        <div className="sticky top-24"><FilterBody categories={categories} priceRange={priceRange} /></div>
      </aside>
      <AnimatePresence>
        {open && (
          <div ref={dialog} className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filtrlar">
            <motion.div className="absolute inset-0 bg-[#0b0e1a]/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div
              className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[2rem] bg-surface p-6"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
            >
              <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line" />
              <div className="mb-4 flex items-center justify-between">
                <p className="font-display text-lg font-semibold">Filtrlar</p>
                <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Yopish"><X className="size-5" /></button>
              </div>
              <FilterBody categories={categories} priceRange={priceRange} />
              <button className="btn-primary mt-6 w-full" onClick={() => setOpen(false)}>Natijalarni ko'rish</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-b border-line py-5 first:pt-0">
      <legend className="eyebrow mb-3">{title}</legend>
      {children}
    </fieldset>
  );
}

function FilterBody({ categories, priceRange }: { categories: Cat[]; priceRange: [number, number] }) {
  const { f, set } = useFilters();
  const [min, setMin] = useState(f.min?.toString() ?? "");
  const [max, setMax] = useState(f.max?.toString() ?? "");
  const applyPrice = () => set({ min: min ? Number(min) : undefined, max: max ? Number(max) : undefined });

  return (
    <div>
      <Group title="Kategoriya">
        <ul className="space-y-0.5">
          {[{ slug: "", name: "Hammasi", count: categories.reduce((n, c) => n + c.count, 0) }, ...categories].map((c) => {
            const active = (f.category ?? "") === c.slug;
            return (
              <li key={c.slug}>
                <button
                  onClick={() => set({ category: c.slug || undefined })}
                  className={cn("relative flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors", active ? "font-semibold text-cobalt" : "hover:bg-surface-2")}
                  aria-pressed={active}
                >
                  {active && <motion.span layoutId="cat-pill" className="absolute inset-0 rounded-xl bg-cobalt-soft" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                  <span className="relative">{c.name}</span>
                  <span className="relative font-mono text-xs text-muted tabular">{c.count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Group>

      <Group title="Narx, so'm">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            applyPrice();
          }}
        >
          <input className="input h-10 px-3 font-mono text-xs" inputMode="numeric" placeholder={formatNumber(priceRange[0])} value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} onBlur={applyPrice} aria-label="Minimal narx" />
          <span className="text-muted">—</span>
          <input className="input h-10 px-3 font-mono text-xs" inputMode="numeric" placeholder={formatNumber(priceRange[1])} value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} onBlur={applyPrice} aria-label="Maksimal narx" />
          {/* a form with two text fields only submits on Enter when it has a submit button */}
          <button type="submit" className="sr-only">Narxni qo'llash</button>
        </form>
      </Group>

      <Group title="Reyting">
        <div className="flex gap-2">
          {[4, 3].map((r) => (
            <button
              key={r}
              onClick={() => set({ rating: f.rating === r ? undefined : r })}
              aria-pressed={f.rating === r}
              className={cn("flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-colors", f.rating === r ? "border-cobalt bg-cobalt-soft text-cobalt" : "border-line hover:border-ink")}
            >
              <Star className="size-3.5 fill-saffron text-saffron" /> {r}+
            </button>
          ))}
        </div>
      </Group>

      <Group title="Boshqa">
        <Toggle label="Faqat sotuvda borlar" on={!!f.stock} onChange={(v) => set({ stock: v || undefined })} />
        <Toggle label="Chegirmadagilar" on={!!f.sale} onChange={(v) => set({ sale: v || undefined })} />
      </Group>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between py-2 text-sm">
      {label}
      <span className={cn("relative h-6 w-10 rounded-full transition-colors", on ? "bg-cobalt" : "bg-line")}>
        <span className={cn("absolute top-1 size-4 rounded-full bg-white shadow transition-transform duration-300 ease-[var(--ease-spring)]", on ? "translate-x-5" : "translate-x-1")} />
      </span>
    </button>
  );
}

export function ActiveChips({ categoryName }: { categoryName?: string }) {
  const { f, set } = useFilters();
  const chips: [string, Partial<CatalogFilters>][] = [];
  if (f.q) chips.push([`«${f.q}»`, { q: undefined }]);
  if (categoryName) chips.push([categoryName, { category: undefined }]);
  if (f.min !== undefined) chips.push([`${formatNumber(f.min)} so'mdan`, { min: undefined }]);
  if (f.max !== undefined) chips.push([`${formatNumber(f.max)} so'mgacha`, { max: undefined }]);
  if (f.rating) chips.push([`${f.rating}+ yulduz`, { rating: undefined }]);
  if (f.stock) chips.push(["Sotuvda bor", { stock: undefined }]);
  if (f.sale) chips.push(["Chegirma", { sale: undefined }]);
  if (!chips.length) return null;
  return (
    <div className="mb-6 flex flex-wrap gap-2">
      <AnimatePresence initial={false}>
        {chips.map(([label, patch]) => (
          <motion.button
            key={label}
            layout
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => set(patch)}
            className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-sm hover:bg-line"
            aria-label={`${label} filtrini olib tashlash`}
          >
            {label} <X className="size-3.5" />
          </motion.button>
        ))}
      </AnimatePresence>
      <button onClick={() => set({ q: undefined, category: undefined, min: undefined, max: undefined, rating: undefined, stock: undefined, sale: undefined })} className="px-2 text-sm text-cobalt hover:underline">
        Hammasini tozalash
      </button>
    </div>
  );
}
