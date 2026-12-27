import type { LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { formatUzs, share, sum } from "@/lib/money";
import { LIST_LIMIT } from "@/server/services/context";
import type { PaymentMethod } from "@/server/services/payments";
import type { Membership } from "@/server/services/tenancy";

// What the three tabs of the reports share.

export type Props = { member: Membership; slug: string; base: string; from: string; to: string };

// One colour per payment method in the list and in the sums.
export const METHOD = {
  card: { tone: "violet", color: "bg-brand-500" },
  cash: { tone: "green", color: "bg-up" },
  transfer: { tone: "amber", color: "bg-today" },
  credit: { tone: "gray", color: "bg-faint" },
} as const satisfies Record<PaymentMethod, object>;

export function Stats({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-2 gap-3 mid:grid-cols-3 wide:grid-cols-6">{children}</dl>;
}

const LOOKS = {
  plain: { box: "card", label: "text-dim", rest: "" },
  violet: { box: "card", label: "text-brand-200", rest: "" },
  amber: { box: "card", label: "text-today", rest: "" },
  red: { box: "card", label: "text-down", rest: "text-down" },
  good: { box: "rounded-[14px] border border-up/40 bg-up/10", label: "text-up", rest: "text-up" },
  bad: { box: "rounded-[14px] border border-late/60 bg-late/15", label: "text-down", rest: "text-down" },
};

export function Stat({ label, note, icon: Icon, look = "plain", children }: { label: string; note: string; icon?: LucideIcon; look?: keyof typeof LOOKS; children: ReactNode }) {
  const { box, label: ink, rest } = LOOKS[look];
  return (
    <div className={`@container min-w-0 p-4 ${box}`}>
      <dt className={`flex items-center justify-between gap-2 text-xs ${ink}`}>
        {label}
        {Icon && <Icon aria-hidden className="size-4 shrink-0 opacity-80" />}
      </dt>
      <dd className="mt-2.5">
        <span className={`block text-[clamp(0.875rem,13cqw,1.25rem)] leading-tight font-medium whitespace-nowrap tabular-nums ${rest}`}>{children}</span>
        <span className={`mt-1.5 block text-[11px] leading-tight ${rest || "text-dim"}`}>{note}</span>
      </dd>
    </div>
  );
}

// The documents on the left, what they add up to on the right (first on small screens).
export function Split({ side, children }: { side: ReactNode; children: ReactNode }) {
  if (!side) return children;
  return (
    <div className="grid grid-cols-1 items-start gap-3 wide:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3 wide:order-last">{side}</div>
      <div className="min-w-0 space-y-3">{children}</div>
    </div>
  );
}

type Part = { value: bigint; color: string };
const positive = (parts: Part[]) => parts.filter((p) => p.value > 0n);

// A whole laid out as its parts. The sums stand beside it as text, so the bars are decorative.
export function StackedBar({ parts }: { parts: Part[] }) {
  return (
    <span aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
      {positive(parts).map((p) => (
        <span key={p.color} className={`min-w-1 basis-0 ${p.color}`} style={{ flexGrow: Number(p.value) }} />
      ))}
    </span>
  );
}

export function Meter({ value, whole, color = "bg-brand-500" }: { value: bigint; whole: bigint; color?: string }) {
  return (
    <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/10">
      <span className={`block h-full min-w-1 rounded-full ${color}`} style={{ width: `${share(value, whole)}%` }} />
    </span>
  );
}

// Each part with its sum and its share. A sum below zero (more was reversed than came in) has no share.
export function Parts({ items, boxed = false }: { items: (Part & { label: string })[]; boxed?: boolean }) {
  const whole = sum(positive(items).map((i) => i.value));
  return (
    <ul className={boxed ? "space-y-2" : "space-y-3"}>
      {items.map((i) => (
        <li key={i.label} className={boxed ? "rounded-xl border border-line bg-canvas px-3.5 py-3" : ""}>
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="flex items-center gap-2 text-sm font-medium">
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${i.color}`} />
              {i.label}
            </span>
            <span className="text-xs whitespace-nowrap text-soft tabular-nums">
              {formatUzs(i.value)} UZS{i.value > 0n && ` · ${share(i.value, whole)}%`}
            </span>
          </span>
          {i.value > 0n && <Meter value={i.value} whole={whole} color={i.color} />}
        </li>
      ))}
    </ul>
  );
}

export async function Limited({ rows }: { rows: number }) {
  const t = await getTranslations("reports");
  return rows < LIST_LIMIT ? null : <p className="mt-4 text-xs text-dim">{t("limited", { count: LIST_LIMIT })}</p>;
}
