"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ShoppingBag, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useCart, cartSubtotal } from "@/store/cart";
import { useCartReady } from "@/store/hydration";
import { formatSum } from "@/lib/money";
import { computeTotals, couponError, type CouponLike } from "@/lib/pricing";
import { checkCoupon } from "@/app/actions/shop";
import { QtyStepper } from "./CartDrawer";

export function CartView() {
  const { lines, setQty, remove, coupon: savedCode, setCoupon } = useCart();
  const [coupon, setCouponData] = useState<CouponLike | null>(null);
  const subtotal = cartSubtotal(lines);
  const totals = computeTotals(subtotal, coupon, "standard");
  const ready = useCartReady();

  if (!ready) return <div className="skeleton h-72 rounded-3xl" />;
  if (lines.length === 0)
    return (
      <div className="flex flex-col items-center gap-4 rounded-[2rem] bg-surface py-24 text-center">
        <div className="grid size-20 place-items-center rounded-full bg-cobalt-soft text-cobalt"><ShoppingBag className="size-9" /></div>
        <p className="font-display text-xl">Savat hozircha bo'sh</p>
        <p className="text-muted">Katalogda 45 ta mahsulot sizni kutmoqda.</p>
        <Link href="/catalog" className="btn-primary">Katalogga o'tish</Link>
      </div>
    );

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <ul className="card divide-y divide-line px-6">
        <AnimatePresence initial={false}>
          {lines.map((l) => (
            <motion.li key={l.key} layout exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.25 }} className="flex gap-4 py-5">
              <Link href={`/product/${l.slug}`} className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-surface-2 sm:size-28">
                <Image src={l.image} alt={l.name} fill sizes="112px" className="object-cover" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link href={`/product/${l.slug}`} className="font-medium hover:text-cobalt">{l.name}</Link>
                {(l.color || l.size) && <p className="text-sm text-muted">{[l.color, l.size].filter(Boolean).join(" · ")}</p>}
                <p className="font-mono text-sm text-muted tabular">{formatSum(l.price)} / dona</p>
                <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                  <QtyStepper value={l.quantity} max={l.stock} onChange={(q) => setQty(l.key, q)} />
                  <p className="font-mono font-semibold tabular">{formatSum(l.price * l.quantity)}</p>
                </div>
              </div>
              <button onClick={() => remove(l.key)} className="self-start text-muted hover:text-anor" aria-label={`${l.name}ni o'chirish`}>
                <Trash2 className="size-4" />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <aside className="card h-fit space-y-5 p-6 lg:sticky lg:top-24">
        <CouponBox
          subtotal={subtotal}
          savedCode={savedCode}
          coupon={coupon}
          onApply={(code, c) => { setCoupon(code); setCouponData(c); }}
          onClear={() => { setCoupon(null); setCouponData(null); }}
        />
        <Totals totals={totals} code={coupon ? savedCode : null} />
        <Link href="/checkout" className="btn-primary h-12 w-full">Rasmiylashtirish</Link>
        <p className="text-center text-xs text-muted">Yakuniy narx va zaxira buyurtma paytida tekshiriladi.</p>
      </aside>
    </div>
  );
}

export function Totals({ totals, code, shippingLabel = "Yetkazish" }: { totals: ReturnType<typeof computeTotals>; code?: string | null; shippingLabel?: string }) {
  return (
    <dl className="space-y-2.5 text-sm">
      <Row k="Mahsulotlar" v={formatSum(totals.subtotal)} />
      {totals.discount > 0 && <Row k={`Chegirma${code ? ` (${code})` : ""}`} v={`−${formatSum(totals.discount)}`} accent />}
      <Row k={shippingLabel} v={totals.shipping ? formatSum(totals.shipping) : "Bepul"} />
      <div className="flex items-baseline justify-between border-t border-line pt-3">
        <dt className="font-medium">Jami</dt>
        <dd className="font-mono text-2xl font-semibold tabular">{formatSum(totals.total)}</dd>
      </div>
    </dl>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{k}</dt>
      <dd className={accent ? "font-mono font-medium text-feruza tabular" : "font-mono tabular"}>{v}</dd>
    </div>
  );
}

export function CouponBox({ subtotal, savedCode, coupon, onApply, onClear }: {
  subtotal: number; savedCode: string | null; coupon: CouponLike | null;
  onApply: (code: string, c: CouponLike) => void; onClear: () => void;
}) {
  const [code, setCode] = useState(savedCode ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const apply = (value: string, quiet = false) =>
    start(async () => {
      const r = await checkCoupon(value, subtotal);
      if (r.ok) {
        onApply(r.code, r.coupon);
        setError(null);
        if (!quiet) toast.success(`${r.code} promokodi qo'llandi`);
      } else {
        setError(r.error);
        if (quiet) onClear();
      }
    });

  const applied = !!coupon;
  // Re-validate a saved code once on mount (subtotal may have changed since it was applied).
  // Mounts only once the cart has rehydrated, so savedCode is already known here.
  useEffect(() => {
    if (savedCode && !applied) apply(savedCode, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // e.g. the cart dropped below the coupon's minimum after it was applied
  const warning = coupon ? couponError(coupon, subtotal) : null;
  if (applied && savedCode)
    return (
      <div>
      <div className="flex items-center justify-between rounded-2xl bg-feruza/10 px-4 py-3 text-sm">
        <span className="flex items-center gap-2 font-medium text-feruza"><Tag className="size-4" /> {savedCode}</span>
        <button onClick={() => { onClear(); setCode(""); }} aria-label="Promokodni olib tashlash" className="text-muted hover:text-ink"><X className="size-4" /></button>
      </div>
      {warning && <p role="status" className="mt-2 text-sm text-anor">{warning}</p>}
      </div>
    );

  return (
    <form onSubmit={(e) => { e.preventDefault(); apply(code); }}>
      <label htmlFor="coupon" className="label">Promokod</label>
      <div className="flex gap-2">
        <input id="coupon" className="input uppercase" value={code} onChange={(e) => setCode(e.target.value)} placeholder="BOZOR10" aria-invalid={!!error} aria-describedby="coupon-err" />
        <button className="btn-ghost shrink-0" disabled={pending || !code}>{pending ? "…" : "Qo'llash"}</button>
      </div>
      <AnimatePresence>
        {error && (
          <motion.p id="coupon-err" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-2 text-sm text-anor">
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </form>
  );
}
