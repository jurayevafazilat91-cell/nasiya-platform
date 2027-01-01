"use client";

import { Check, PackagePlus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { type Good, type Goods, withMarkup } from "@/lib/goods";
import { formatUzs, parseUzs } from "@/lib/money";
import { addGoodsAction } from "./actions";
import { Card, Thinking } from "./answers";

// Goods read off a supplier's document (DECISIONS D-055): a list to look over, and one button that adds it.

type Document = Omit<Extract<Goods, { kind: "goods" }>, "rows"> & { rows: (Good & { now: string | null })[] };
export type GoodsReply = Document | { kind: "other" } | { error: "off" | "failed" | "limit" };

export function GoodsAnswer({ slug, reply, onDone }: { slug: string; reply?: GoodsReply; onDone: () => void }) {
  const t = useTranslations("goods");
  if (!reply)
    return (
      <Card>
        <Thinking>{t("reading")}</Thinking>
        <p className="mt-2.5 text-xs text-faint">{t("privacy")}</p>
      </Card>
    );
  if ("error" in reply) return <Card>{t(reply.error)}</Card>;
  return reply.kind === "other" ? <Card>{t("other")}</Card> : <GoodsList slug={slug} document={reply} onDone={onDone} />;
}

// `own`: a price the markup does not change, typed here or already in the store.
type Row = Document["rows"][number] & { on: boolean; costText: string; own: string | null };
const inSum = (sum: string | bigint | null) => (sum === null ? "" : formatUzs(sum));

function GoodsList({ slug, document, onDone }: { slug: string; document: Document; onDone: () => void }) {
  const t = useTranslations("goods");
  const product = useTranslations("products");
  const errors = useTranslations("errors");
  const [percent, setPercent] = useState("10");
  const [rows, setRows] = useState<Row[]>(() => document.rows.map((r) => ({ ...r, on: true, costText: inSum(r.cost), own: r.now && inSum(r.now) })));
  const [problem, setProblem] = useState<string>();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ added: number; updated: number }>();

  const change = (at: number, to: Partial<Row>) => {
    setRows((now) => now.map((r, i) => (i === at ? { ...r, ...to } : r)));
    setProblem(undefined);
  };
  const priceOf = (r: Row) => {
    const cost = parseUzs(r.costText);
    return r.own ?? inSum(cost && /^\d{1,3}$/.test(percent) ? withMarkup(cost, Number(percent)) : null);
  };
  const wrong = (r: Row) => ({ product: r.product.trim().length < 2, cost: parseUzs(r.costText) === null, price: !parseUzs(priceOf(r)) });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    for (const [i, r] of rows.entries()) {
      const field = r.on && Object.entries(wrong(r)).find(([, bad]) => bad)?.[0];
      if (!field) continue;
      setTried(true);
      setProblem(t("missing"));
      return (e.currentTarget.elements.namedItem(`${field}-${i}`) as HTMLElement).focus();
    }
    setBusy(true);
    setProblem(undefined);
    const chosen = rows.filter((r) => r.on).map((r) => ({ product: r.product, variant: r.variant, brand: r.brand, category: r.category, serial: r.serial, price: parseUzs(priceOf(r))!.toString(), cost: parseUzs(r.costText)!.toString() }));
    const result = await addGoodsAction(slug, chosen).catch(() => null);
    setBusy(false);
    if (!result) return setProblem(t("notAdded"));
    if ("error" in result) return setProblem(errors(result.error));
    setDone(result);
    onDone();
  };

  if (done)
    return (
      <Card>
        <p className="flex items-start gap-3 text-[15px] text-white">
          <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-up/15 text-up">
            <Check className="size-3.5" strokeWidth={3} />
          </span>
          <span>
            {done.added > 0 && t("added", { count: done.added })} {done.updated > 0 && t("updated", { count: done.updated })} {done.added + done.updated === 0 && t("nothing")}
          </span>
        </p>
        <Link href={`/app/${slug}/products`} className="btn mt-4 min-h-11 w-full rounded-2xl">
          {t("see")}
        </Link>
      </Card>
    );

  const count = rows.filter((r) => r.on).length;
  const pieces = rows.every((r) => r.qty) ? rows.reduce((n, r) => n + r.qty!, 0) : 0;
  return (
    <Card title={t("title")}>
      <p>
        {t("found", { count: rows.length, pieces })} {document.adds && document.total && t("adds", { sum: formatUzs(document.total) })} {document.vat && t("vat")}
      </p>
      {document.adds === false && <p className="mt-1 text-warn">{t("addsNot")}</p>}
      {document.foreign && <p className="mt-1 text-warn">{t("foreign")}</p>}
      {/* Off: the window's log would read every keystroke aloud. */}
      <form onSubmit={submit} noValidate aria-live="off" className="mt-3">
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-white/7 bg-white/3 py-2 pr-2 pl-3.5">
            {t("markup")}
            <input value={percent} onChange={(e) => setPercent(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" autoComplete="off" className={`${FIELD} w-20! text-right font-mono`} />
          </label>
          <ul className="divide-y divide-white/6 overflow-hidden rounded-2xl border border-white/7 bg-white/3">
            {rows.map((r, i) => {
              const bad = tried && r.on ? wrong(r) : undefined;
              const [cost, price] = [parseUzs(r.costText), parseUzs(priceOf(r))];
              return (
                <li key={i} className="flex items-start gap-2.5 p-3">
                  <input type="checkbox" checked={r.on} onChange={(e) => change(i, { on: e.target.checked })} aria-label={t("pick", { name: `${r.product} ${r.variant}` })} className="mt-1 size-5 shrink-0 accent-brand-500" />
                  <div className={`min-w-0 flex-1 transition-opacity duration-150 ${r.on ? "" : "opacity-45"}`}>
                    {/* A long name is seen whole: it has to be compared with the paper. */}
                    <textarea name={`product-${i}`} rows={1} value={r.product} onChange={(e) => change(i, { product: e.target.value.replace(/\n/g, " ") })} maxLength={100} aria-label={product("name")} aria-invalid={bad?.product} className={`${WORDS} block field-sizing-content resize-none font-semibold text-white`} />
                    <input value={r.variant} onChange={(e) => change(i, { variant: e.target.value })} maxLength={60} autoComplete="off" aria-label={product("variantName")} placeholder={product("variantName")} className={WORDS} />
                    <p className="mt-0.5 text-xs text-dim">{[r.category, r.qty && t("pieces", { count: r.qty }), r.serial && "IMEI / S/N"].filter(Boolean).join(" · ")}</p>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-dim">
                      <label>
                        {product("cost")}
                        <input name={`cost-${i}`} value={r.costText} onChange={(e) => change(i, { costText: e.target.value })} onBlur={() => cost !== null && change(i, { costText: inSum(cost) })} inputMode="numeric" autoComplete="off" aria-invalid={bad?.cost} className={`${FIELD} ${SUM}`} />
                      </label>
                      <label>
                        {product("price")}
                        <input name={`price-${i}`} value={priceOf(r)} onChange={(e) => change(i, { own: e.target.value })} onBlur={() => r.own !== null && price !== null && change(i, { own: inSum(price) })} inputMode="numeric" autoComplete="off" aria-invalid={bad?.price} className={`${FIELD} ${SUM} text-white`} />
                      </label>
                    </div>
                    {!r.sure && <p className="mt-2 text-xs text-warn">{t("check")}</p>}
                    {r.now && r.own === inSum(r.now) && <p className="mt-2 text-xs text-dim">{t("known")}</p>}
                    {cost !== null && price !== null && price < cost && <p className="mt-2 text-xs text-warn">{t("below")}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          <p role="alert" className="text-xs text-warn empty:hidden">
            {problem}
          </p>
          <button disabled={busy || count === 0} className="btn-violet min-h-11 w-full rounded-2xl font-semibold">
            <PackagePlus aria-hidden className="size-4" />
            {t(busy ? "adding" : "add", { count })}
          </button>
        </fieldset>
      </form>
    </Card>
  );
}

// 16 px on a phone: Safari zooms into a smaller field.
const TYPED = "w-full min-w-0 rounded-lg border text-base leading-snug placeholder:text-faint aria-invalid:border-late lg:text-sm";
const FIELD = `${TYPED} border-white/8 bg-white/4 px-2.5 py-1.5`;
// A name reads as a line of the list until it is pointed at.
const WORDS = `${TYPED} -ml-1.5 w-[calc(100%+0.375rem)]! border-transparent bg-transparent px-1.5 py-0.5 hover:border-white/10 focus:bg-white/4`;
const SUM = "mt-1 font-mono font-medium [word-spacing:-0.25em]";
