import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { formatUzs } from "@/lib/money";

// Small display pieces shared by the operations pages (phases 3–11).

// Badge tone of an agreement as staff see it (server/services/agreements viewStatus).
export const AGREEMENT_TONE = { pending: "amber", active: "blue", overdue: "pink", completed: "green", disputed: "amber", cancelled: "gray" } as const;
export const SALE_TONE = { completed: "green", partially_returned: "amber", returned: "gray", cancelled: "gray" } as const;

// Whole UZS, grouped the same on server and client (lib/money).
export function Uzs({ value, strong = false }: { value: bigint | string | number; strong?: boolean }) {
  return (
    <span className={`whitespace-nowrap tabular-nums ${strong ? "font-bold" : ""}`}>
      {formatUzs(value)} <span className="text-[0.8em] font-semibold text-slate-400">UZS</span>
    </span>
  );
}

const darkInput = "rounded-xl border border-white/10 bg-ink-800 px-3 py-2 text-sm text-white placeholder:text-white/40 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-400/40";
const darkButton = "pressable rounded-xl bg-white px-4 py-2 text-sm font-bold text-ink-950 hover:bg-white/90";

// GET search inside a PageHero: works without JavaScript, the query stays in the URL.
export function SearchForm({ label, placeholder, q, submit, children }: { label: string; placeholder: string; q?: string; submit: string; children?: ReactNode }) {
  return (
    <form role="search" className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 flex-1 sm:max-w-sm">
        <span className="sr-only">{label}</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
        <input name="q" type="search" defaultValue={q} placeholder={placeholder} className={`${darkInput} w-full pl-9`} />
      </label>
      {children}
      <button className={darkButton}>{submit}</button>
    </form>
  );
}

export function DateRangeForm({ from, to, labels, children }: { from: string; to: string; labels: { from: string; to: string; apply: string }; children?: ReactNode }) {
  return (
    <form className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-xs text-white/60">
        {labels.from}
        <input type="date" name="from" defaultValue={from} className={darkInput} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-white/60">
        {labels.to}
        <input type="date" name="to" defaultValue={to} className={darkInput} />
      </label>
      {children}
      <button className={darkButton}>{labels.apply}</button>
    </form>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-8 text-center text-sm text-slate-500">
        {children}
      </td>
    </tr>
  );
}

// Label/value rows of a receipt or document.
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 border-b border-dashed border-slate-200 py-1.5">
          <dt className="text-slate-500">{label}</dt>
          <dd className="text-right font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// Horizontal bars for money series (a week of sales, takings by method). The figures are in the
// text, so the bars are decorative.
export function MoneyBars({ items }: { items: { label: string; value: bigint }[] }) {
  const max = items.reduce((m, i) => (i.value > m ? i.value : m), 1n);
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.label} className="grid grid-cols-[6rem_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-slate-500">{i.label}</span>
          <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Number((i.value * 1000n) / max) / 10}%` }} />
          </span>
          <Uzs value={i.value} />
        </li>
      ))}
    </ul>
  );
}

// Pages outside the staff app (customer portal, storefront, public notices): a dark band with the
// title and the content in a centred column.
export function PublicShell({ kicker, title, lead, children }: { kicker?: string; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="rounded-b-3xl bg-ink-950 px-4 pt-10 pb-24 text-white">
        <div className="mx-auto max-w-3xl">
          {kicker && <p className="text-xs font-bold tracking-wide text-brand-300 uppercase">{kicker}</p>}
          <h1 className="mt-1 text-[28px] leading-tight font-bold tracking-tight text-balance">{title}</h1>
          {lead && <div className="mt-2 text-sm text-white/60">{lead}</div>}
        </div>
      </header>
      <main className="mx-auto -mt-16 max-w-3xl space-y-4 px-3 pb-12">{children}</main>
    </>
  );
}
