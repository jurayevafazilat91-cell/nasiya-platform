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
    <span className={`whitespace-nowrap tabular-nums ${strong ? "font-medium" : ""}`}>
      {formatUzs(value)} <span className="text-[0.6em] text-faint">UZS</span>
    </span>
  );
}

// GET search inside a PageHero: works without JavaScript, the query stays in the URL.
export function SearchForm({ label, placeholder, q, submit, children }: { label: string; placeholder: string; q?: string; submit: string; children?: ReactNode }) {
  return (
    <form role="search" className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 flex-1 sm:max-w-sm">
        <span className="sr-only">{label}</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
        <input name="q" type="search" defaultValue={q} placeholder={placeholder} className="field py-2 pl-9 text-sm" />
      </label>
      {children}
      <button className="btn">{submit}</button>
    </form>
  );
}

export function DateRangeForm({ from, to, labels, children }: { from: string; to: string; labels: { from: string; to: string; apply: string }; children?: ReactNode }) {
  return (
    <form className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-xs text-dim">
        {labels.from}
        <input type="date" name="from" defaultValue={from} className="field w-auto py-2 text-sm" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-dim">
        {labels.to}
        <input type="date" name="to" defaultValue={to} className="field w-auto py-2 text-sm" />
      </label>
      {children}
      <button className="btn">{labels.apply}</button>
    </form>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-8 text-center text-sm text-dim">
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
        <div key={label} className="flex justify-between gap-4 border-b border-dashed border-line py-1.5">
          <dt className="text-dim">{label}</dt>
          <dd className="text-right font-medium">{value}</dd>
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
          <span className="truncate text-dim">{i.label}</span>
          <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-inset">
            <span className="block h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400" style={{ width: `${Number((i.value * 1000n) / max) / 10}%` }} />
          </span>
          <Uzs value={i.value} />
        </li>
      ))}
    </ul>
  );
}

// Pages outside the staff app (portal, storefront, plans, notices): a centred title in the landing
// page's top light. `header` is the site's TopBar, left out on pages a store's customer opens.
export function PublicShell({ header, footer, kicker, title, lead, actions, children }: { header?: ReactNode; footer?: ReactNode; kicker?: string; title: string; lead?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flow-root min-h-dvh bg-[radial-gradient(35%_520px_at_50%_0,#3c394d,#33303f_35%,#211f2c_65%,transparent),linear-gradient(#1c1b22,#141318_600px)]">
      {header}
      <main className="mx-auto max-w-[1000px] px-4 pt-10 pb-16 lg:pt-14">
        <div className="mb-10 text-center">
          {kicker && <p className="lit-pill mx-auto mb-4 w-fit px-4 py-1.5 text-xs text-soft">{kicker}</p>}
          <h1 className="text-[32px] leading-[1.05] font-light text-balance lg:text-[52px]">{title}</h1>
          {lead && <div className="mx-auto mt-4 max-w-2xl text-base font-light text-soft text-pretty lg:text-lg">{lead}</div>}
          {actions && <div className="mt-6 flex justify-center">{actions}</div>}
        </div>
        <div className="space-y-4">{children}</div>
      </main>
      {footer}
    </div>
  );
}
