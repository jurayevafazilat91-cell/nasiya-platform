"use client";

import { Minus, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Uzs } from "@/components/data";
import { formatDate } from "@/lib/dates";
import { completeSaleAction, quoteAction, searchCustomersAction, searchProductsAction } from "./actions";

type Hit = Extract<Awaited<ReturnType<typeof searchProductsAction>>, { items: unknown }>["items"][number];
type Person = Awaited<ReturnType<typeof searchCustomersAction>>["items"][number];
type Quote = Extract<Awaited<ReturnType<typeof quoteAction>>, { items: unknown }>;
type Line = { key: string; variantId: string; label: string; price: string; isSerialized: boolean; units: Hit["units"]; unitId: string | null; qty: number; discount: string };

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 15);
const big = (v: string) => BigInt(v || "0");
const input = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const label = "mb-1 block text-xs font-semibold text-slate-600";

// Point of sale (USER_FLOWS 5 and 6): search, cart, then a cash or an installment checkout.
// Prices and stock are only shown here; the server reprices and rechecks everything.
export function PosClient(props: { slug: string; branches: { id: string; name: string }[]; canInstallment: boolean; defaultFirstDue: string }) {
  const t = useTranslations("pos");
  const c = useTranslations("common");
  const errors = useTranslations("errors");
  const [branchId, setBranchId] = useState(props.branches[0]?.id ?? "");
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
  // One key per checkout screen: a retried submit cannot create a second sale.
  const [key] = useState(() => crypto.randomUUID());
  const [searching, startSearch] = useTransition();
  const [busy, startBusy] = useTransition();

  // Debounced product search; an exact IMEI/serial puts that unit first.
  useEffect(() => {
    if (q.trim().length < 2 || !branchId) return;
    const id = setTimeout(() => startSearch(async () => {
      const r = await searchProductsAction(props.slug, branchId, q);
      if ("error" in r) setError(r.error);
      else setHits(r.items);
    }), 250);
    return () => clearTimeout(id);
  }, [q, branchId, props.slug]);

  useEffect(() => {
    if (who.trim().length < 2) return;
    const id = setTimeout(async () => setPeople((await searchCustomersAction(props.slug, who)).items), 250);
    return () => clearTimeout(id);
  }, [who, props.slug]);

  // Results of an older query stay in state; show them only while the query is long enough.
  const shownHits = q.trim().length >= 2 && branchId ? hits : [];
  const shownPeople = who.trim().length >= 2 ? people : [];
  const cashPrice = useMemo(() => lines.reduce((s, l) => s + big(l.price) * BigInt(l.qty) - big(l.discount), 0n), [lines]);
  const taken = new Set(lines.map((l) => l.unitId).filter(Boolean));

  const change = (k: string, patch: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));
    setQuote(null);
  };
  const add = (h: Hit) => {
    setError(null);
    setQuote(null);
    if (h.isSerialized) {
      const unit = [h.matchedUnitId, ...h.units.map((u) => u.id)].find((u) => u && !taken.has(u)) ?? null;
      if (!unit) return setError("unitUnavailable");
      setLines((ls) => [...ls, { key: unit, variantId: h.variantId, label: `${h.productName} ${h.variantName ?? ""}`.trim(), price: h.price, isSerialized: true, units: h.units, unitId: unit, qty: 1, discount: "0" }]);
    } else {
      const same = lines.find((l) => l.variantId === h.variantId);
      if (same) return change(same.key, { qty: same.qty + 1 });
      setLines((ls) => [...ls, { key: h.variantId, variantId: h.variantId, label: `${h.productName} ${h.variantName ?? ""}`.trim(), price: h.price, isSerialized: false, units: [], unitId: null, qty: 1, discount: "0" }]);
    }
    setQ("");
  };
  const setTerm = (patch: Partial<typeof terms>) => {
    setTerms((x) => ({ ...x, ...patch }));
    setQuote(null);
  };

  const calculate = () =>
    startBusy(async () => {
      setError(null);
      const r = await quoteAction(props.slug, JSON.stringify({ cashPrice: cashPrice.toString(), markup: terms.markup || "0", downPayment: terms.downPayment || "0", count: Number(terms.count), firstDue: terms.firstDue }));
      if ("error" in r) setError(r.error ?? "badRequest");
      else setQuote(r);
    });

  const complete = () =>
    startBusy(async () => {
      setError(null);
      const payload = {
        branchId,
        customerId: customer?.id ?? null,
        type,
        method,
        idempotencyKey: key,
        lines: lines.map((l) => ({ variantId: l.variantId, unitId: l.unitId, qty: l.qty, discount: l.discount || "0" })),
        terms: type === "installment" ? { markup: terms.markup || "0", downPayment: terms.downPayment || "0", count: Number(terms.count), firstDue: terms.firstDue, downMethod: terms.downMethod } : null,
      };
      // On success the action redirects; only refusals come back.
      const r = await completeSaleAction(props.slug, JSON.stringify(payload));
      if (r?.error) setError(r.error);
    });

  const ready = lines.length > 0 && cashPrice >= 0n && (type === "cash" || (customer && quote && !quote.blocked));

  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-5">
      <section aria-labelledby="pos-search" className="space-y-4 rounded-2xl bg-white p-5 shadow-card xl:col-span-3">
        <div className="flex flex-wrap items-end gap-3">
          {props.branches.length > 1 && (
            <label className="w-48">
              <span className={label}>{t("branch")}</span>
              <select
                className={input}
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setLines([]);
                  setHits([]);
                }}
              >
                {props.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="min-w-60 flex-1">
            <span id="pos-search" className={label}>
              {t("search")}
            </span>
            <span className="relative block">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input className={`${input} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} autoFocus autoComplete="off" />
            </span>
          </label>
        </div>
        {q.trim().length >= 2 && (
          <ul aria-live="polite" aria-busy={searching} className="divide-y divide-slate-100 rounded-xl border border-slate-100">
            {!searching && shownHits.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">{t("noResults")}</li>}
            {shownHits.map((h) => {
              const free = h.isSerialized ? h.units.filter((u) => !taken.has(u.id)).length : h.onHand - (lines.find((l) => l.variantId === h.variantId)?.qty ?? 0);
              return (
                <li key={h.variantId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {h.productName} {h.variantName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {h.sku} · {t("onHand", { count: Math.max(free, 0) })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Uzs value={h.price} strong />
                    <button type="button" disabled={free <= 0} onClick={() => add(h)} className="pressable inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700 disabled:bg-slate-300">
                      <Plus aria-hidden className="size-3.5" />
                      {free > 0 ? t("add") : t("outOfStock")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <h2 className="pt-2 text-lg font-bold">{t("cart")}</h2>
        {lines.length === 0 ? (
          <p className="rounded-xl bg-muted px-4 py-6 text-center text-sm text-slate-500">{t("cartEmpty")}</p>
        ) : (
          <ul className="space-y-2">
            {lines.map((l) => (
              <li key={l.key} className="grid gap-3 rounded-xl border border-slate-100 p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{l.label}</p>
                  {l.isSerialized ? (
                    <label className="mt-1 block">
                      <span className="sr-only">{t("unit")}</span>
                      <select className={`${input} py-1.5 font-mono text-xs`} value={l.unitId ?? ""} onChange={(e) => change(l.key, { unitId: e.target.value })}>
                        {l.units
                          .filter((u) => u.id === l.unitId || !taken.has(u.id))
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.label}
                            </option>
                          ))}
                      </select>
                    </label>
                  ) : (
                    <p className="text-xs text-slate-500">
                      <Uzs value={l.price} />
                    </p>
                  )}
                </div>
                {!l.isSerialized ? (
                  <div className="flex items-center gap-1" role="group" aria-label={t("qty")}>
                    <button type="button" aria-label="−1" onClick={() => change(l.key, { qty: Math.max(1, l.qty - 1) })} className="pressable grid size-8 place-items-center rounded-lg border border-slate-200">
                      <Minus aria-hidden className="size-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-bold tabular-nums">{l.qty}</span>
                    <button type="button" aria-label="+1" onClick={() => change(l.key, { qty: l.qty + 1 })} className="pressable grid size-8 place-items-center rounded-lg border border-slate-200">
                      <Plus aria-hidden className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <Uzs value={l.price} />
                )}
                <label className="w-32">
                  <span className={label}>{t("discount")}</span>
                  <input className={`${input} py-1.5`} inputMode="numeric" value={l.discount} onChange={(e) => change(l.key, { discount: digits(e.target.value) })} />
                </label>
                <button type="button" onClick={() => (setLines((ls) => ls.filter((x) => x.key !== l.key)), setQuote(null))} aria-label={t("remove")} className="pressable grid size-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50">
                  <Trash2 aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label={t("checkout")} className="h-fit space-y-4 rounded-2xl bg-white p-5 shadow-card xl:sticky xl:top-4 xl:col-span-2">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-slate-500">{t("total")}</span>
          <span className="text-2xl font-bold">
            <Uzs value={cashPrice} />
          </span>
        </div>

        {props.canInstallment && (
          <div role="radiogroup" aria-label={t("type")} className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {(["cash", "installment"] as const).map((x) => (
              <button key={x} type="button" role="radio" aria-checked={type === x} onClick={() => (setType(x), setQuote(null))} className={`rounded-lg py-2 text-sm font-bold transition-colors ${type === x ? "bg-white shadow-sm" : "text-slate-500"}`}>
                {t(`types.${x}`)}
              </button>
            ))}
          </div>
        )}

        <div>
          <span className={label}>
            {t("customer")} {type === "cash" && <span className="font-normal text-slate-400">({t("optional")})</span>}
          </span>
          {customer ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-2">
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <UserRound aria-hidden className="size-4 shrink-0 text-brand-600" />
                <span className="truncate font-semibold">{customer.fullName}</span>
                <span className="font-mono text-xs text-slate-500">{customer.phone}</span>
              </span>
              <button type="button" onClick={() => setCustomer(null)} aria-label={t("customerChange")} className="pressable rounded-lg p-1 hover:bg-white">
                <X aria-hidden className="size-4" />
              </button>
            </div>
          ) : (
            <>
              <input className={input} value={who} onChange={(e) => setWho(e.target.value)} placeholder={t("customerPlaceholder")} aria-label={t("customer")} autoComplete="off" />
              {shownPeople.length > 0 && (
                <ul className="mt-1 divide-y divide-slate-100 rounded-xl border border-slate-100">
                  {shownPeople.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => (setCustomer(p), setWho(""), setPeople([]))} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
                        <span className="font-semibold">{p.fullName}</span>
                        <span className="font-mono text-xs text-slate-500">{p.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <a href={`/app/${props.slug}/customers#add`} className="mt-1 inline-block text-xs font-semibold text-brand-700 hover:underline">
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
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={label}>{t("markup")}</span>
                <input className={input} inputMode="numeric" value={terms.markup} onChange={(e) => setTerm({ markup: digits(e.target.value) })} />
              </label>
              <label>
                <span className={label}>{t("downPayment")}</span>
                <input className={input} inputMode="numeric" value={terms.downPayment} onChange={(e) => setTerm({ downPayment: digits(e.target.value) })} />
              </label>
              <label>
                <span className={label}>{t("count")}</span>
                <input className={input} inputMode="numeric" value={terms.count} onChange={(e) => setTerm({ count: digits(e.target.value).slice(0, 2) })} />
              </label>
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
            <button type="button" disabled={busy || lines.length === 0} onClick={calculate} className="pressable w-full rounded-xl border border-brand-200 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-50">
              {t("quote")}
            </button>
            {quote && (
              <div className="space-y-2 rounded-xl bg-muted p-3 text-sm">
                <p className="flex justify-between">
                  <span className="text-slate-500">{t("totalWithMarkup")}</span>
                  <Uzs value={quote.total} strong />
                </p>
                <p className="text-xs text-slate-500">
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
                  <div role="alert" className={`rounded-lg px-3 py-2 text-xs ${quote.blocked ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-900"}`}>
                    <p className="font-bold">{quote.blocked ? t("blocked") : t("warnings")}</p>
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

        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
            {errors(error)}
          </p>
        )}
        <button type="button" disabled={!ready || busy || !key} onClick={complete} className="pressable w-full rounded-xl bg-ink-950 py-3 text-sm font-bold text-white hover:bg-ink-800 disabled:opacity-50">
          {busy ? t("completing") : type === "cash" ? t("completeCash") : t("completeInstallment")}
        </button>
        {type === "installment" && !customer && <p className="text-xs text-slate-500">{t("needCustomer")}</p>}
        {type === "installment" && customer && !quote && lines.length > 0 && <p className="text-xs text-slate-500">{t("needQuote")}</p>}
      </section>
    </div>
  );
}
