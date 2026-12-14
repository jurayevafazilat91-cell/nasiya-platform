"use client";
import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Banknote, Check, CreditCard, Loader2, MapPin, Rocket, Truck } from "lucide-react";
import { toast } from "sonner";
import { useCart, cartSubtotal } from "@/store/cart";
import { useCartReady } from "@/store/hydration";
import { computeTotals, SHIPPING, FREE_SHIPPING_FROM, type CouponLike, type Delivery } from "@/lib/pricing";
import { formatSum } from "@/lib/money";
import { placeOrder } from "@/app/actions/checkout";
import { refreshCart } from "@/store/refresh";
import { CouponBox, Totals } from "../CartView";
import { CardPreview } from "./CardPreview";
import { cn } from "@/lib/cn";

export const CITIES = ["Toshkent", "Toshkent viloyati", "Samarqand", "Buxoro", "Andijon", "Farg'ona", "Namangan", "Qashqadaryo", "Surxondaryo", "Xorazm", "Navoiy", "Jizzax", "Sirdaryo", "Qoraqalpog'iston"];

type Address = { id: string; fullName: string; phone: string; city: string; address: string };
const STEPS = ["Manzil", "Yetkazish", "To'lov"];

export function CheckoutForm({ user, addresses }: { user: { name: string; phone: string }; addresses: Address[] }) {
  const router = useRouter();
  const { lines, coupon: code, setCoupon, clear } = useCart();
  const hydrated = useCartReady();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [addr, setAddr] = useState(() => {
    const a = addresses[0];
    return { fullName: a?.fullName ?? user.name, phone: a?.phone ?? user.phone, city: a?.city ?? "Toshkent", address: a?.address ?? "" };
  });
  const [saveAddress, setSaveAddress] = useState(addresses.length === 0);
  const [note, setNote] = useState("");
  const [delivery, setDelivery] = useState<Delivery>("standard");
  const [payment, setPayment] = useState<"card" | "cash">("card");
  const [card, setCard] = useState({ number: "", exp: "", cvc: "", name: "" });
  const [cvcFocus, setCvcFocus] = useState(false);
  const [coupon, setCouponData] = useState<CouponLike | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [placed, setPlaced] = useState(false);

  const subtotal = cartSubtotal(lines);
  const totals = computeTotals(subtotal, coupon, delivery);

  if (!hydrated || placed) return <div className="skeleton h-[480px] rounded-3xl" />;
  if (!lines.length)
    return (
      <div className="flex flex-col items-center gap-4 rounded-[2rem] bg-surface py-24 text-center">
        <p className="font-display text-xl">Savat bo'sh — rasmiylashtirish uchun mahsulot qo'shing</p>
        <Link href="/catalog" className="btn-primary">Katalogga o'tish</Link>
      </div>
    );

  const go = (n: number) => {
    setError(null);
    setDir(n > step ? 1 : -1);
    setStep(n);
  };

  const addrError =
    addr.fullName.trim().length < 3 ? "To'liq ismni kiriting" :
    !/^\+?998\d{9}$/.test(addr.phone.replace(/[^\d+]/g, "")) ? "Telefon: +998 XX XXX XX XX" :
    addr.address.trim().length < 5 ? "Manzilni to'liq kiriting" : null;

  function submit() {
    setError(null);
    start(async () => {
      const r = await placeOrder({
        items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, color: l.color, size: l.size })),
        address: addr,
        delivery,
        note: note || undefined,
        couponCode: coupon ? code ?? undefined : undefined,
        saveAddress,
        expectedTotal: totals.total,
        ...(payment === "card" ? { payment: "card" as const, card } : { payment: "cash" as const }),
      });
      if (!r.ok) {
        setError(r.error);
        toast.error(r.error);
        if (r.field?.startsWith("address")) go(0);
        if (r.field === "prices") refreshCart();
        return;
      }
      setPlaced(true);
      clear();
      router.push(`/order/${r.orderId}?new=1`);
    });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="card overflow-hidden">
        <ol className="flex border-b border-line">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <button
                onClick={() => i < step && go(i)}
                disabled={i > step}
                className={cn("relative flex w-full items-center justify-center gap-2 py-4 text-sm font-medium transition-colors", i === step ? "text-ink" : i < step ? "text-feruza" : "text-muted")}
                aria-current={i === step ? "step" : undefined}
              >
                <span className={cn("grid size-6 place-items-center rounded-full font-mono text-xs transition-colors", i < step ? "bg-feruza text-white" : i === step ? "bg-cobalt text-on-cobalt" : "bg-surface-2")}>
                  {i < step ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className="hidden sm:inline">{s}</span>
                {i === step && <motion.span layoutId="step-line" className="absolute inset-x-0 -bottom-px h-0.5 bg-cobalt" />}
              </button>
            </li>
          ))}
        </ol>

        <div className="relative overflow-hidden p-6 sm:p-8">
          <AnimatePresence mode="popLayout" custom={dir} initial={false}>
            <motion.div
              key={step}
              custom={dir}
              variants={{
                enter: (d: number) => ({ x: d * 60, opacity: 0 }),
                center: { x: 0, opacity: 1 },
                exit: (d: number) => ({ x: d * -60, opacity: 0 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              {step === 0 && (
                <div className="space-y-4">
                  {addresses.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {addresses.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => setAddr({ fullName: a.fullName, phone: a.phone, city: a.city, address: a.address })}
                          className={cn("flex gap-3 rounded-2xl border p-4 text-left text-sm transition-colors", addr.address === a.address ? "border-cobalt bg-cobalt-soft" : "border-line hover:border-ink")}
                        >
                          <MapPin className="size-4 shrink-0 text-cobalt" />
                          <span><b className="block">{a.city}</b>{a.address}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="Qabul qiluvchi" value={addr.fullName} onChange={(v) => setAddr({ ...addr, fullName: v })} autoComplete="name" />
                    <Input label="Telefon" value={addr.phone} onChange={(v) => setAddr({ ...addr, phone: v })} placeholder="+998 90 123 45 67" inputMode="tel" autoComplete="tel" />
                  </div>
                  <div>
                    <label htmlFor="city" className="label">Viloyat / shahar</label>
                    <select id="city" className="input" value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })}>
                      {CITIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <Input label="Manzil" value={addr.address} onChange={(v) => setAddr({ ...addr, address: v })} placeholder="Tuman, ko'cha, uy, xonadon" autoComplete="street-address" />
                  <div>
                    <label htmlFor="note" className="label">Kuryer uchun izoh <span className="text-muted">(ixtiyoriy)</span></label>
                    <textarea id="note" className="input h-20 py-3" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: domofon 45" />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} className="size-4 accent-[var(--cobalt)]" />
                    Manzilni keyingi xaridlar uchun saqlash
                  </label>
                  {error && <p role="alert" className="text-sm text-anor">{error}</p>}
                  <button className="btn-primary h-12 w-full sm:w-auto" onClick={() => (addrError ? setError(addrError) : go(1))}>Davom etish</button>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <Option group="d" icon={Truck} active={delivery === "standard"} onClick={() => setDelivery("standard")} title="Standart — 1–3 kun"
                    text={subtotal - totals.discount >= FREE_SHIPPING_FROM ? "Bepul" : `${formatSum(SHIPPING.standard)} · ${formatSum(FREE_SHIPPING_FROM)}dan bepul`} />
                  <Option group="d" icon={Rocket} active={delivery === "express"} onClick={() => setDelivery("express")} title="Tezkor — bugun yoki ertaga" text={formatSum(SHIPPING.express)} />
                  <div className="flex gap-3 pt-2">
                    <button className="btn-ghost" onClick={() => go(0)}>Orqaga</button>
                    <button className="btn-primary h-12 flex-1 sm:flex-none" onClick={() => go(2)}>Davom etish</button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Option group="p" icon={CreditCard} active={payment === "card"} onClick={() => setPayment("card")} title="Karta orqali" text="Uzcard, Humo, Visa" />
                    <Option group="p" icon={Banknote} active={payment === "cash"} onClick={() => setPayment("cash")} title="Qabul qilganda" text="Naqd yoki terminal" />
                  </div>
                  <AnimatePresence initial={false}>
                    {payment === "card" && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                        <div className="grid items-center gap-6 pt-2 md:grid-cols-2">
                          <CardPreview {...card} flipped={cvcFocus} />
                          <div className="space-y-3">
                            <Input label="Karta raqami" value={card.number.replace(/(.{4})/g, "$1 ").trim()} inputMode="numeric" autoComplete="cc-number" placeholder="4242 4242 4242 4242"
                              onChange={(v) => setCard({ ...card, number: v.replace(/\D/g, "").slice(0, 16) })} />
                            <Input label="Karta egasi" value={card.name} autoComplete="cc-name" placeholder="ALI VALIYEV" onChange={(v) => setCard({ ...card, name: v.toUpperCase() })} />
                            <div className="grid grid-cols-2 gap-3">
                              <Input label="Muddati" value={card.exp} inputMode="numeric" autoComplete="cc-exp" placeholder="OO/YY"
                                onChange={(v) => { const d = v.replace(/\D/g, "").slice(0, 4); setCard({ ...card, exp: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }); }} />
                              <Input label="CVC" value={card.cvc} inputMode="numeric" autoComplete="cc-csc" placeholder="123"
                                onFocus={() => setCvcFocus(true)} onBlur={() => setCvcFocus(false)}
                                onChange={(v) => setCard({ ...card, cvc: v.replace(/\D/g, "").slice(0, 3) })} />
                            </div>
                            <p className="text-xs text-muted">Demo: 4242 4242 4242 4242 — muvaffaqiyatli, 4000 0000 0000 0002 — rad etiladi.</p>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <AnimatePresence>
                    {error && (
                      <motion.p role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-anor/10 px-4 py-3 text-sm text-anor">
                        {error}
                      </motion.p>
                    )}
                  </AnimatePresence>
                  <div className="flex gap-3">
                    <button className="btn-ghost" onClick={() => go(1)} disabled={pending}>Orqaga</button>
                    <button className="btn-primary h-12 flex-1" onClick={submit} disabled={pending}>
                      {pending && <Loader2 className="size-4 animate-spin" />}
                      {payment === "card" ? `${formatSum(totals.total)} to'lash` : "Buyurtma berish"}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <aside className="card h-fit space-y-5 p-6 lg:sticky lg:top-24">
        <p className="font-display font-semibold">Buyurtma ({lines.reduce((n, l) => n + l.quantity, 0)} ta)</p>
        <ul className="max-h-64 space-y-3 overflow-y-auto pr-1">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-3">
              <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                <Image src={l.image} alt="" fill sizes="56px" className="object-cover" />
                <span className="absolute right-0.5 top-0.5 grid size-5 place-items-center rounded-full bg-ink font-mono text-[10px] text-bg">{l.quantity}</span>
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate">{l.name}</p>
                <p className="text-xs text-muted">{[l.color, l.size].filter(Boolean).join(" · ")}</p>
              </div>
              <p className="font-mono text-sm tabular">{formatSum(l.price * l.quantity)}</p>
            </li>
          ))}
        </ul>
        <CouponBox
          subtotal={subtotal}
          savedCode={code}
          coupon={coupon}
          onApply={(c, data) => { setCoupon(c); setCouponData(data); }}
          onClear={() => { setCoupon(null); setCouponData(null); }}
        />
        <Totals totals={totals} code={coupon ? code : null} />
      </aside>
    </div>
  );
}

function Input({ label, onChange, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> & { label: string; onChange: (v: string) => void }) {
  const id = `ck-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="input" onChange={(e) => onChange(e.target.value)} {...props} />
    </div>
  );
}

function Option({ icon: Icon, active, onClick, title, text, group }: { icon: React.ElementType; active: boolean; onClick: () => void; title: string; text: string; group: string }) {
  return (
    <button
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn("flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-all", active ? "border-cobalt bg-cobalt-soft shadow-[0_0_0_3px_var(--cobalt-soft)]" : "border-line hover:border-ink")}
    >
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl transition-colors", active ? "bg-cobalt text-on-cobalt" : "bg-surface-2")}><Icon className="size-5" /></span>
      <span className="flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block font-mono text-xs text-muted">{text}</span>
      </span>
      <span className={cn("grid size-5 place-items-center rounded-full border-2 transition-colors", active ? "border-cobalt" : "border-line")}>
        {active && <motion.span layoutId={`dot-${group}`} className="size-2.5 rounded-full bg-cobalt" />}
      </span>
    </button>
  );
}
