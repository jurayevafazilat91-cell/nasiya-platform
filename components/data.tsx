import { ListFilter, Search } from "lucide-react";
import type { ReactNode } from "react";
import { formatUzs } from "@/lib/money";

// Small display pieces shared by the operations pages (phases 3–11).

// Badge tone of an agreement as the seller sees it (server/services/agreements viewStatus).
export const AGREEMENT_TONE = { pending: "amber", active: "blue", overdue: "pink", completed: "green", disputed: "amber", cancelled: "gray" } as const;
export const SALE_TONE = { completed: "green", partially_returned: "amber", returned: "gray", cancelled: "gray" } as const;
// Nothing of the sum is left: lists strike it through.
export const isVoid = (status: keyof typeof SALE_TONE) => status === "cancelled" || status === "returned";

// Whole UZS, grouped the same on server and client (lib/money).
export function Uzs({ value, strong = false }: { value: bigint | string | number; strong?: boolean }) {
  return (
    <span className={`whitespace-nowrap tabular-nums ${strong ? "font-medium" : ""}`}>
      {formatUzs(value)} <span className="text-[0.6em] text-faint">UZS</span>
    </span>
  );
}

// The same sum with digits that roll into place on the dashboard's first opening (globals.css
// `.roll`). The two digits before the real one exist only as generated content, so the text is
// always the true sum: for screen readers it is one plain number.
export function RollingUzs({ value }: { value: bigint }) {
  const text = formatUzs(value);
  return (
    <span className="whitespace-nowrap">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex overflow-clip tabular-nums">
        {[...text].map((ch, i) => {
          const digit = Number.parseInt(ch, 10);
          return Number.isNaN(digit) ? (
            <span key={i}>{ch}</span>
          ) : (
            <span key={i} className="roll" data-from={`${(digit + 8) % 10}\n${(digit + 9) % 10}`} style={{ animationDelay: `${i * 30}ms` }}>
              {ch}
            </span>
          );
        })}
      </span>{" "}
      <span className="text-[0.6em] text-faint">UZS</span>
    </span>
  );
}

// GET search inside a PageHero: works without JavaScript, the query stays in the URL.
export function SearchForm({ label, placeholder, q, submit }: { label: string; placeholder: string; q?: string; submit: string }) {
  return (
    <form role="search" className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 flex-1 sm:max-w-sm">
        <span className="sr-only">{label}</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
        <input name="q" type="search" defaultValue={q} placeholder={placeholder} className="field py-2 pl-9 text-sm" />
      </label>
      <button className="btn">{submit}</button>
    </form>
  );
}

export function DateRangeForm({ from, to, labels, children }: { from: string; to: string; labels: { from: string; to: string; apply: string }; children?: ReactNode }) {
  const day = (name: string, label: string, value: string) => (
    <label className="field flex w-auto items-center gap-1.5 rounded-full py-2 text-[13px] text-dim max-sm:flex-1 max-sm:gap-1 max-sm:px-2 max-sm:text-xs has-[input:focus]:border-brand-400 has-[input:focus]:shadow-[0_0_0_3px_rgb(109_64_210/0.3)]">
      {label}:
      <input type="date" name={name} defaultValue={value} required className="flex-1 bg-transparent font-medium text-white tabular-nums outline-none [&::-webkit-calendar-picker-indicator]:ms-1" />
    </label>
  );
  return (
    <form className="flex flex-wrap items-center gap-2">
      {day("from", labels.from, from)}
      {day("to", labels.to, to)}
      {children}
      <button className="btn-violet py-2 max-sm:w-full">
        <ListFilter aria-hidden className="size-4" />
        {labels.apply}
      </button>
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

// Pages outside a store (the customer's link, choosing or opening a store): a centred title in the
// landing page's top light. `header` is the site's TopBar, left out on the customer's page.
export function PublicShell({ header, kicker, title, lead, actions, children }: { header?: ReactNode; kicker?: string; title: string; lead?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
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
    </div>
  );
}
