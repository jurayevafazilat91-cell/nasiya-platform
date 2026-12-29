"use client";

import { Minus, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import { motion } from "motion/react";
import { unstable_rethrow } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useMemo, useState, useTransition } from "react";
import { Uzs } from "@/components/data";
import { SPRING } from "@/components/motion";
import { formatDate } from "@/lib/dates";
import { completeSaleAction, quoteAction, searchCustomersAction, searchProductsAction } from "./actions";
import { Scan } from "./scan";

type Hit = Extract<Awaited<ReturnType<typeof searchProductsAction>>, { items: unknown }>["items"][number];
type Person = Awaited<ReturnType<typeof searchCustomersAction>>["items"][number];
type Sold = NonNullable<Awaited<ReturnType<typeof completeSaleAction>>["sold"]>;
type Quote = Extract<Awaited<ReturnType<typeof quoteAction>>, { items: unknown }>;
type Line = { key: string; variantId: string; label: string; price: string; isSerialized: boolean; serial: string; qty: number; discount: string };

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 15);
const big = (v: string) => BigInt(v || "0");
const input = "field text-sm";
const label = "mb-1 block text-xs font-medium text-dim";
const TERMS = ["3", "6", "12"];

// A sum's field with its unit inside, so nobody types a percent. The unit is part of the label's text.
const Sum = ({ children }: { children: ReactNode }) => (
  <span className="relative block [&>input]:pr-11">
    {children}
    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-faint">UZS</span>
  </span>
);

// Point of sale (USER_FLOWS 5 and 6): search, cart, then a cash or an installment checkout.
// Prices are only shown here; the server reprices and rechecks everything.
export function PosClient(props: { slug: string; defaultFirstDue: string }) {
  const t = useTranslations("pos");
  const c = useTranslations("common");
  const errors = useTranslations("errors");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [type, setType] = useState<"cash" | "installment">("cash");
  const [method, setMethod] = useState<"cash" | "card" | "transfer">("cash");
  const [who, setWho] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [customer, setCustomer] = useState<Person | null>(null);
  const [terms, setTerms] = useState({ markup: "0", downPayment: "0", count: "6", firstDue: props.defaultFirstDue, downMethod: "cash" as "cash" | "card" | "transfer" });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Devices of the cart that were sold before, and the seller's word that they came back.
  const [sold, setSold] = useState<Sold>([]);
  const [resell, setResell] = useState(false);
  // One key per checkout screen: a retried submit cannot create a second sale.
  const [key] = useState(() => crypto.randomUUID());
  const [searching, startSearch] = useTransition();
  const [busy, startBusy] = useTransition();

  // No answer (no connection): the cart and the key stay, so the same sale can be sent again. A redirect arrives
  // as an error too and goes on.
  const noAnswer = (key: "offline" | "noAnswer") => (e: unknown) => {
    unstable_rethrow(e);
    return { error: key };
  };

  // Debounced product search.
  useEffect(() => {
    if (q.trim().length < 2) return;
    const id = setTimeout(() => startSearch(async () => {
      const r = await searchProductsAction(props.slug, q).catch(noAnswer("noAnswer"));
      if ("error" in r) setError(r.error);
      else {
        setHits(r.items);
        setError((x) => (x === "noAnswer" ? null : x));
      }
    }), 250);
    return () => clearTimeout(id);
  }, [q, props.slug]);

  useEffect(() => {
    if (who.trim().length < 2) return;
    const id = setTimeout(async () => {
      const r = await searchCustomersAction(props.slug, who).catch(noAnswer("noAnswer"));
      if ("error" in r) setError(r.error);
      else {
        setPeople(r.items);
        setError((x) => (x === "noAnswer" ? null : x));
      }
    }, 250);
    return () => clearTimeout(id);
  }, [who, props.slug]);

  // Results of an older query stay in state; show them only while the query is long enough.
  const shownHits = q.trim().length >= 2 ? hits : [];
  const shownPeople = who.trim().length >= 2 ? people : [];
  const cashPrice = useMemo(() => lines.reduce((s, l) => s + big(l.price) * BigInt(l.qty) - big(l.discount), 0n), [lines]);

  const change = (k: string, patch: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));
    setSold([]);
    if (!("serial" in patch)) setQuote(null); // a code changes no sum
  };
  const add = (h: Hit) => {
    setError(null);
    setQuote(null);
    setQ("");
    // Each item sold by IMEI or serial number is a line of its own.
    const same = h.isSerialized ? undefined : lines.find((l) => l.variantId === h.variantId);
    if (same) return change(same.key, { qty: same.qty + 1 });
    setLines((ls) => [...ls, { key: crypto.randomUUID(), variantId: h.variantId, label: `${h.productName} ${h.variantName}`.trim(), price: h.price, isSerialized: h.isSerialized, serial: "", qty: 1, discount: "0" }]);
  };
  const setTerm = (patch: Partial<typeof terms>) => {
    setTerms((x) => ({ ...x, ...patch }));
    setQuote(null);
  };

  const calculate = () =>
    startBusy(async () => {
      setError(null);
      const r = await quoteAction(props.slug, JSON.stringify({ cashPrice: cashPrice.toString(), markup: terms.markup || "0", downPayment: terms.downPayment || "0", count: Number(terms.count), firstDue: terms.firstDue })).catch(noAnswer("noAnswer"));
      if ("error" in r) setError(r.error ?? "badRequest");
      else setQuote(r);
    });

  const complete = () =>
    startBusy(async () => {
      setError(null);
      const payload = {
        customerId: customer?.id ?? null,
        type,
        method,
        idempotencyKey: key,
        lines: lines.map((l) => ({ variantId: l.variantId, serial: l.isSerialized ? l.serial : null, qty: l.qty, discount: l.discount || "0" })),
        terms: type === "installment" ? { markup: terms.markup || "0", downPayment: terms.downPayment || "0", count: Number(terms.count), firstDue: terms.firstDue, downMethod: terms.downMethod } : null,
        resold: sold.map((s) => s.serial),
      };
      // On success the action redirects; only refusals come back.
      const r = await completeSaleAction(props.slug, JSON.stringify(payload)).catch(noAnswer("offline"));
      if (r && "sold" in r && r.sold) {
        setSold(r.sold);
        setResell(false);
      } else if (r?.error) setError(r.error);
    });

  // The first thing still missing, said under the button; the other reasons to keep it off have a notice of their own.
  const missing = lines.some((l) => l.isSerialized && !l.serial.trim())
    ? errors("serialRequired")
    : cashPrice < 0n
      ? errors("discountInvalid")
      : type === "installment" && !customer
        ? t("needCustomer")
        : type === "installment" && !quote && lines.length > 0
          ? t("needQuote")
          : null;
  const ready = !missing && lines.length > 0 && (sold.length === 0 || resell) && (type === "cash" || !quote?.blocked);

  return (
    <div className="mt-4 grid grid-cols-1 gap-4 wide:grid-cols-5">
      <section aria-labelledby="pos-search" className="card space-y-4 p-5 wide:col-span-3">
        <label className="block">
          <span id="pos-search" className={label}>
            {t("search")}
          </span>
          <span className="relative block">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input className={`${input} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} autoFocus autoComplete="off" />
          </span>
        </label>
        {q.trim().length >= 2 && (
          <ul aria-live="polite" aria-busy={searching} className="divide-y divide-line rounded-xl border border-line">
            {!searching && shownHits.length === 0 && <li className="px-4 py-3 text-sm text-dim">{t("noResults")}</li>}
            {shownHits.map((h) => (
                <li key={h.variantId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {h.productName} {h.variantName}
                    </p>
                    <p className="text-xs text-dim">
                      {h.sku}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Uzs value={h.price} strong />
                    <button type="button" onClick={() => add(h)} className="btn-violet px-3 py-1.5 text-xs">
                      <Plus aria-hidden className="size-3.5" />
                      {t("add")}
                    </button>
                  </div>
                </li>
            ))}
          </ul>
        )}

        <h2 className="pt-2 text-lg font-medium">{t("cart")}</h2>
        {lines.length === 0 ? (
          <p className="rounded-xl bg-inset px-4 py-6 text-center text-sm text-dim">{t("cartEmpty")}</p>
        ) : (
          <ul className="space-y-2">
            {lines.map((l) => (
              <li key={l.key} className="appear grid grid-cols-1 gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{l.label}</p>
                  {l.isSerialized ? (
                    <div className="mt-1 flex items-center gap-2">
                      <label className="min-w-0 flex-1">
                        <span className="sr-only">{t("serial")}</span>
                        <input className={`${input} py-1.5 font-mono text-xs`} value={l.serial} onChange={(e) => change(l.key, { serial: e.target.value })} placeholder={t("serial")} maxLength={40} autoComplete="off" autoFocus />
                      </label>
                      <Scan onCode={(serial) => change(l.key, { serial })} />
                    </div>
                  ) : (
                    <p className="text-xs text-dim">
                      <Uzs value={l.price} />
                    </p>
                  )}
                </div>
                {!l.isSerialized ? (
                  <div className="flex items-center gap-1" role="group" aria-label={t("qty")}>
                    <button type="button" aria-label="−1" onClick={() => change(l.key, { qty: Math.max(1, l.qty - 1) })} className="press grid size-8 place-items-center rounded-lg border border-line">
                      <Minus aria-hidden className="size-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-medium tabular-nums">{l.qty}</span>
                    <button type="button" aria-label="+1" onClick={() => change(l.key, { qty: l.qty + 1 })} className="press grid size-8 place-items-center rounded-lg border border-line">
                      <Plus aria-hidden className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <Uzs value={l.price} />
                )}
                <label className="w-32">
                  <span className={label}>{t("discount")}</span>
                  <Sum>
                    <input className={`${input} py-1.5`} inputMode="numeric" value={l.discount} onChange={(e) => change(l.key, { discount: digits(e.target.value) })} />
                  </Sum>
                </label>
                <button type="button" onClick={() => (setLines((ls) => ls.filter((x) => x.key !== l.key)), setSold([]), setQuote(null))} aria-label={t("remove")} className="press grid size-9 place-items-center rounded-lg text-down hover:bg-down/10">
                  <Trash2 aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label={t("checkout")} className="card h-fit space-y-4 p-5 wide:sticky wide:top-4 wide:col-span-2">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-dim">{t("total")}</span>
          <span className="text-2xl font-medium">
            <Uzs value={cashPrice} />
          </span>
        </div>

        <div role="radiogroup" aria-label={t("type")} className="grid grid-cols-2 gap-1 rounded-xl bg-inset p-1">
          {(["cash", "installment"] as const).map((x) => (
            <button key={x} type="button" role="radio" aria-checked={type === x} onClick={() => (setType(x), setQuote(null))} className={`press relative rounded-lg py-2 text-sm font-medium ${type === x ? "text-white" : "text-dim hover:text-white"}`}>
              {type === x && <motion.span layoutId="pay-type" transition={SPRING} className="card-inner absolute inset-0 rounded-lg!" />}
              <span className="relative">{t(`types.${x}`)}</span>
            </button>
          ))}
        </div>

        <div>
          <span className={label}>
            {t("customer")} {type === "cash" && <span className="font-normal text-faint">({t("optional")})</span>}
          </span>
          {customer ? (
            <div className="appear flex items-center justify-between gap-2 rounded-xl bg-brand-500/15 px-3 py-2">
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <UserRound aria-hidden className="size-4 shrink-0 text-brand-300" />
                <span className="truncate font-medium">{customer.fullName}</span>
                <span className="font-mono text-xs text-dim">{customer.phone}</span>
              </span>
              <button type="button" onClick={() => setCustomer(null)} aria-label={t("customerChange")} className="press rounded-lg p-1 hover:bg-white/10">
                <X aria-hidden className="size-4" />
              </button>
            </div>
          ) : (
            <>
              <input className={input} value={who} onChange={(e) => setWho(e.target.value)} placeholder={t("customerPlaceholder")} aria-label={t("customer")} autoComplete="off" />
              {shownPeople.length > 0 && (
                <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
                  {shownPeople.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => (setCustomer(p), setWho(""), setPeople([]))} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-inset">
                        <span className="font-medium">{p.fullName}</span>
                        <span className="font-mono text-xs text-dim">{p.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <a href={`/app/${props.slug}/customers#add`} className="mt-1 inline-block text-xs font-medium text-brand-300 hover:underline">
                {t("newCustomer")}
              </a>
            </>
          )}
        </div>

        {type === "cash" ? (
          <label className="block">
            <span className={label}>{t("method")}</span>
            <select className={input} value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
              {(["cash", "card", "transfer"] as const).map((m) => (
                <option key={m} value={m}>
                  {c(`methods.${m}`)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="appear space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={label}>{t("markup")}</span>
                <Sum>
                  <input className={input} inputMode="numeric" value={terms.markup} onChange={(e) => setTerm({ markup: digits(e.target.value) })} />
                </Sum>
              </label>
              <label>
                <span className={label}>{t("downPayment")}</span>
                <Sum>
                  <input className={input} inputMode="numeric" value={terms.downPayment} onChange={(e) => setTerm({ downPayment: digits(e.target.value) })} />
                </Sum>
              </label>
              <div>
                <label>
                  <span className={label}>{t("count")}</span>
                  <input className={input} inputMode="numeric" value={terms.count} onChange={(e) => setTerm({ count: digits(e.target.value).slice(0, 2) })} />
                </label>
                <div role="group" aria-label={t("count")} className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {TERMS.map((n) => (
                    <button key={n} type="button" aria-pressed={terms.count === n} onClick={() => setTerm({ count: n })} className={`press rounded-lg border py-1.5 text-xs font-medium tabular-nums ${terms.count === n ? "border-brand-400 bg-brand-500/20 text-white" : "border-line text-dim hover:text-white"}`}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <label>
                <span className={label}>{t("firstDue")}</span>
                <input className={input} type="date" value={terms.firstDue} onChange={(e) => setTerm({ firstDue: e.target.value })} />
              </label>
            </div>
            {big(terms.downPayment) > 0n && (
              <label className="block">
                <span className={label}>{t("downMethod")}</span>
                <select className={input} value={terms.downMethod} onChange={(e) => setTerm({ downMethod: e.target.value as typeof terms.downMethod })}>
                  {(["cash", "card", "transfer"] as const).map((m) => (
                    <option key={m} value={m}>
                      {c(`methods.${m}`)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" disabled={busy || lines.length === 0} onClick={calculate} className="press w-full rounded-xl border border-brand-400/40 py-2.5 text-sm font-medium text-brand-300 hover:bg-brand-500/15 disabled:opacity-50">
              {t("quote")}
            </button>
            {quote && (
              <div className="appear space-y-2 rounded-xl bg-inset p-3 text-sm">
                <p className="flex justify-between">
                  <span className="text-dim">{t("totalWithMarkup")}</span>
                  <Uzs value={quote.total} strong />
                </p>
                <p className="text-xs text-dim">
                  {t("overpayment", { percent: quote.overpaymentPercent })}
                  {quote.annualMarkupPercent && ` · ${t("annual", { percent: quote.annualMarkupPercent })}`}
                </p>
                <ol className="max-h-48 space-y-0.5 overflow-auto text-xs">
                  {quote.items.map((i) => (
                    <li key={i.seq} className="flex justify-between tabular-nums">
                      <span>
                        {i.seq === 0 ? t("down") : `${i.seq}.`} {formatDate(i.dueDate)}
                      </span>
                      <Uzs value={i.amount} />
                    </li>
                  ))}
                </ol>
                {quote.warnings.length > 0 && (
                  <div role="alert" className={`rounded-lg px-3 py-2 text-xs ${quote.blocked ? "bg-down/10 text-down" : "bg-warn/10 text-warn"}`}>
                    <p className="font-medium">{quote.blocked ? t("blocked") : t("warnings")}</p>
                    <ul className="list-disc pl-4">
                      {quote.warnings.map((w) => (
                        <li key={w}>{t(`pq294.${w}`)}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {sold.length > 0 && (
          <div className="appear space-y-2 rounded-xl bg-warn/10 px-3 py-2.5 text-sm text-warn">
            <div role="alert">
              <p className="font-medium">{errors("serialSold")}</p>
              <ul className="mt-1 space-y-0.5 text-xs">
                {sold.map((s) => (
                  <li key={s.serial}>
                    <span className="font-mono break-all">{s.serial}</span>:{" "}
                    <a href={`/app/${props.slug}/sales/${s.saleId}`} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-white">
                      {t("soldIn", { number: s.number, date: formatDate(s.date) })}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <label className="flex items-center gap-2.5 py-1 text-white">
              <input type="checkbox" className="checkbox" checked={resell} onChange={(e) => setResell(e.target.checked)} />
              {t("resell")}
            </label>
          </div>
        )}
        {error && (
          <p role="alert" className="appear rounded-xl bg-down/10 px-3 py-2 text-sm font-medium text-down">
            {errors(error)}
          </p>
        )}
        <button type="button" disabled={!ready || busy || !key} onClick={complete} className="btn-violet w-full py-3">
          {busy ? t("completing") : type === "cash" ? t("completeCash") : t("completeInstallment")}
        </button>
        {missing && <p className="text-xs text-dim">{missing}</p>}
      </section>
    </div>
  );
}
