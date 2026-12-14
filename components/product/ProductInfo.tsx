"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { Truck, RotateCcw, ShieldCheck } from "lucide-react";
import type { ProductDTO } from "@/lib/products";
import { discountPercent } from "@/lib/money";
import { Price } from "../Price";
import { Stars } from "../Stars";
import { AddToCartButton } from "../AddToCartButton";
import { WishlistButton } from "../WishlistButton";
import { QtyStepper } from "../CartDrawer";
import { cn } from "@/lib/cn";

export function ProductInfo({ p }: { p: ProductDTO }) {
  const [color, setColor] = useState(p.colors[0]);
  const [size, setSize] = useState(p.sizes[0]);
  const [qty, setQty] = useState(1);
  const off = discountPercent(p.price, p.oldPrice);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="eyebrow">{p.brand}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{p.name}</h1>
        <div className="mt-3 flex items-center gap-3">
          {p.reviewCount > 0 ? (
            <a href="#reviews" className="hover:underline"><Stars value={p.rating} count={p.reviewCount} /></a>
          ) : (
            <span className="text-sm text-muted">Hali sharh yo'q</span>
          )}
          <span className="text-line">|</span>
          <span className="text-sm text-muted"><span className="font-mono tabular">{p.sold}</span> ta sotilgan</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Price price={p.price} oldPrice={p.oldPrice} size="lg" />
        {off > 0 && <span className="rounded-full bg-anor px-2.5 py-1 font-mono text-xs font-semibold text-on-anor">−{off}%</span>}
      </div>

      <StockLine stock={p.stock} />

      {p.colors.length > 0 && (
        <Choice label="Rang" value={color}>
          {p.colors.map((c) => (
            <Chip key={c} active={c === color} onClick={() => setColor(c)} layoutId="color">{c}</Chip>
          ))}
        </Choice>
      )}
      {p.sizes.length > 0 && (
        <Choice label="O'lcham" value={size}>
          {p.sizes.map((s) => (
            <Chip key={s} active={s === size} onClick={() => setSize(s)} layoutId="size" mono>{s}</Chip>
          ))}
        </Choice>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {p.stock > 0 && <QtyStepper value={qty} max={p.stock} onChange={setQty} />}
        <AddToCartButton
          product={{ id: p.id, slug: p.slug, name: p.name, image: p.images[0], price: p.price, stock: p.stock }}
          color={color}
          size={size}
          qty={qty}
          imageSelector="#product-main-image img"
          className="flex-1"
        />
        <WishlistButton id={p.id} name={p.name} className="size-12 border border-line" />
      </div>

      <ul className="grid gap-3 rounded-3xl bg-surface p-5 text-sm">
        <li className="flex gap-3"><Truck className="size-5 shrink-0 text-cobalt" /> Toshkent bo'ylab ertaga, viloyatlarga 2–3 kunda</li>
        <li className="flex gap-3"><RotateCcw className="size-5 shrink-0 text-cobalt" /> 14 kun ichida bepul qaytarish</li>
        <li className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-cobalt" /> Rasmiy kafolat va sifat sertifikati</li>
      </ul>
    </div>
  );
}

function StockLine({ stock }: { stock: number }) {
  if (stock <= 0) return <p className="flex items-center gap-2 text-sm font-medium text-anor"><span className="size-2 rounded-full bg-anor" /> Sotuvda yo'q</p>;
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-feruza opacity-60" />
        <span className="relative size-2 rounded-full bg-feruza" />
      </span>
      {stock <= 5 ? <span className="font-medium text-anor">Shoshiling: atigi <b>{stock} ta</b> qoldi</span> : "Sotuvda bor, omborda tayyor"}
    </p>
  );
}

function Choice({ label, value, children }: { label: string; value?: string; children: React.ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label}>
      <p className="mb-2 text-sm">{label}: <span className="font-semibold">{value}</span></p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Chip({ active, onClick, children, layoutId, mono }: { active: boolean; onClick: () => void; children: React.ReactNode; layoutId: string; mono?: boolean }) {
  return (
    <button
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn("relative min-w-12 rounded-full border px-4 py-2 text-sm transition-colors", active ? "border-transparent text-on-cobalt" : "border-line hover:border-ink", mono && "font-mono")}
    >
      {active && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-full bg-cobalt" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
      <span className="relative">{children}</span>
    </button>
  );
}
