"use client";

import { BadgeCheck, ChartNoAxesColumn, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Stars } from "@/components/stars";
import { Badge } from "@/components/ui";
import type { FactRow, Facts } from "@/lib/assistant";
import { DUE_AHEAD, initials } from "@/lib/dashboard";
import { formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { ByHand } from "../due-detail";
import { STATE, useStateLabel } from "../due-state";

// What the assistant says: a card per question.

export const NAME = "Tally AI";

export type Kind = "today" | "sms" | "ahead" | "biggest" | "free";
// A model's answer to a free question; undefined while it is on its way.
export type Reply = { text: string; agreements: { id: string; number: number; name: string }[] } | { error: "off" | "failed" | "limit" };

export function Answer({ slug, kind, reply, facts, onAsk, onRetry }: { slug: string; kind: Kind; reply?: Reply; facts?: Facts | "failed"; onAsk: (kind: Kind, text: string) => void; onRetry: () => void }) {
  const t = useTranslations("assistant");
  const common = useTranslations("common");
  const days = { days: DUE_AHEAD };
  if (kind === "free" && reply) return <Card title={NAME}>{"text" in reply ? <Said slug={slug} {...reply} /> : t(`free.${reply.error}`)}</Card>;
  if (!facts || kind === "free")
    return (
      <Card title={NAME}>
        <span className="flex items-center gap-3 text-dim">
          <TallyMarks />
          {t(kind === "free" ? "free.thinking" : "counting")}
        </span>
      </Card>
    );
  if (facts === "failed")
    return (
      <Card title={NAME}>
        <p>{t("failed")}</p>
        <button type="button" onClick={onRetry} className="btn mt-3">
          {common("retry")}
        </button>
      </Card>
    );
  if (kind === "today") return <Today slug={slug} facts={facts} onAsk={onAsk} />;
  if (kind === "biggest")
    return (
      <Card title={t("ask.biggest")}>
        <p>{facts.biggest.length ? t("biggestLead", days) : t("aheadNone", days)}</p>
        <People slug={slug} today={facts.today} rows={facts.biggest} />
      </Card>
    );
  const rows = kind === "sms" ? facts.due.rows : facts.upcoming.rows;
  return (
    <Card title={t("texts")}>
      <p>{rows.length ? t("textsLead") : t("aheadNone", days)}</p>
      <People slug={slug} today={facts.today} rows={rows} withText />
    </Card>
  );
}

// A model knows a customer only by the agreement's number; the name is put back here.
function Said({ slug, text, agreements }: { slug: string } & Extract<Reply, { text: string }>) {
  const t = useTranslations("assistant");
  return (
    <>
      <p className="leading-relaxed whitespace-pre-line text-pretty">
        {text.split(/(№\s?\d+)/).map((part, i) => {
          const row = i % 2 ? agreements.find((r) => r.number === Number(part.replace(/\D/g, ""))) : undefined;
          if (!row) return part;
          return (
            <Link key={i} href={`/app/${slug}/agreements/${row.id}`} className="font-medium text-white underline underline-offset-2">
              {part} {row.name}
            </Link>
          );
        })}
      </p>
      <p className="mt-2.5 border-t border-line pt-2 text-xs text-dim">{t("free.check")}</p>
    </>
  );
}

function Today({ slug, facts, onAsk }: { slug: string; facts: Facts; onAsk: (kind: Kind, text: string) => void }) {
  const t = useTranslations("assistant");
  const status = useTranslations("agreements.itemStatus");
  const { due, overdue, upcoming } = facts;
  const lit = (state: "due" | "overdue") => ({ amount: formatUzs(facts[state].total), sum: (text: ReactNode) => <span className={`${MONO} ${STATE[state].sum}`}>{text}</span> });
  const write = t("ask.sms", { count: due.customers });
  const parts = (["overdue", "due", "upcoming"] as const).filter((s) => facts[s].total > 0n);
  return (
    <Card
      title={t("summary")}
      badge={
        <Badge tone="green">
          <BadgeCheck aria-hidden className="size-3.5" />
          {t("ready")}
        </Badge>
      }
    >
      <p className="leading-relaxed text-pretty">
        {due.rows.length ? t.rich("dueToday", { count: due.customers, ...lit("due") }) : t("dueNone")} {overdue.rows.length ? t.rich("late", { count: overdue.rows.length, ...lit("overdue") }) : t("lateNone")}
      </p>
      {parts.length > 0 && (
        <div className="mt-3 rounded-xl border border-line bg-canvas px-3 py-2.5">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-dim">
            {t("share")}
            <span className="text-[13px] text-white">
              <Sum value={due.total + overdue.total + upcoming.total} /> <span className="font-mono text-[11px]">UZS</span>
            </span>
          </p>
          <span aria-hidden className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full">
            {parts.map((s) => (
              <span key={s} className={`min-w-1 ${STATE[s].dot}`} style={{ flex: `${Number(facts[s].total)} 0 0` }} />
            ))}
          </span>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-dim">
            {parts.map((s) => (
              <li key={s} className="flex items-center gap-1.5">
                <span aria-hidden className={`size-1.5 rounded-full ${STATE[s].dot}`} />
                {status(s)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {facts.first.length > 0 && (
        <>
          <h4 className="mt-3 text-xs font-medium text-dim">{t("first")}</h4>
          <People slug={slug} today={facts.today} rows={facts.first} />
        </>
      )}
      {facts.first.length > 0 && (
        <div className="mt-3 grid gap-2 border-t border-line pt-3">
          {due.rows.length > 0 && (
            <button type="button" onClick={() => onAsk("sms", write)} className="btn-violet min-h-10 rounded-[10px] border-brand-500/70 bg-linear-to-r from-brand-500 to-[#2e1e5c] font-semibold">
              <SendHorizontal aria-hidden className="size-4" />
              {write}
            </button>
          )}
          {overdue.rows.length > 0 && (
            <Link href={`/app/${slug}/reports?tab=debt`} className="btn min-h-10">
              <ChartNoAxesColumn aria-hidden className="size-4" />
              {t("report")}
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}

function Card({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <div className="card p-3.5 text-sm text-soft">
      <div className="mb-2.5 flex items-center gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-full border border-brand-500/50 bg-brand-500/20 text-brand-200">
          <Stars className="size-3.5" />
        </span>
        <h3 className="flex-1 font-sans text-sm font-semibold tracking-normal text-white">{title}</h3>
        {badge}
      </div>
      {children}
    </div>
  );
}

function People({ slug, today, rows, withText = false }: { slug: string; today: string; rows: FactRow[]; withText?: boolean }) {
  const labelOf = useStateLabel(today);
  const views = useTranslations("agreements.views");
  return (
    <ul className="mt-2 grid gap-1.5">
      {rows.map((r) => (
        <li key={r.id} className="min-w-0 rounded-xl border border-line bg-canvas">
          <Link href={`/app/${slug}/agreements/${r.id}`} className="press flex items-center gap-2.5 rounded-xl px-2.5 py-2 [--press:0.985] hover:bg-inset">
            <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full border text-[11px] font-semibold ${STATE[r.state].badge}`}>
              {initials(r.customerName)}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span title={r.customerName} className="block truncate font-semibold text-white">{r.customerName}</span>
              <span className={`mt-0.5 block text-xs first-letter:uppercase ${r.state === "overdue" ? STATE.overdue.sum : "text-dim"}`}>
                {labelOf(r)}
                {r.state !== "overdue" && ` · ${formatDate(r.dueDate).slice(0, 5)}`}
                {r.disputed && <span className="text-warn"> · {views("disputed")}</span>}
              </span>
            </span>
            <span className={STATE[r.state].sum}>
              <Sum value={r.amount} />
            </span>
          </Link>
          {withText && (
            <div className="space-y-2.5 border-t border-line p-2.5">
              <p className="text-[13px] leading-snug text-pretty whitespace-pre-line">{r.text}</p>
              <ByHand phone={r.phone} text={r.text} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

const MONO = "font-mono font-medium whitespace-nowrap [word-spacing:-0.25em]";

export function Sum({ value }: { value: bigint }) {
  return <span className={MONO}>{formatUzs(value)}</span>;
}

// Four strokes and one across: how debts were counted before there was paper.
function TallyMarks() {
  return (
    <svg aria-hidden viewBox="0 0 30 20" className="tally h-5 shrink-0 text-brand-300" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      {["M5 3v14", "M11.5 3v14", "M18 3v14", "M24.5 3v14", "M2 15 28 5"].map((d, i) => (
        <path key={d} d={d} pathLength={1} style={{ animationDelay: `${i * 140}ms` }} />
      ))}
    </svg>
  );
}
