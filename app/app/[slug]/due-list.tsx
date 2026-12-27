"use client";

import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import type { MouseEvent, ReactNode } from "react";
import { EASE_OUT, SPRING } from "@/components/motion";
import { DUE_AHEAD, type DueState } from "@/lib/dashboard";
import { formatDate } from "@/lib/dates";
import { formatUzs, sum } from "@/lib/money";
import { Mark, type Picked, type Row, STATE, StateBadge, useStateLabel } from "./due-state";

const COLUMNS: DueState[][] = [["overdue"], ["paid"], ["upcoming", "due"]]; // the owner's order
const CARDS = 6; // in a column, until "more" is pressed
const GLIDE = { duration: 0.3, ease: EASE_OUT };

// Who has to pay as a board: late, those who have just paid, then the coming ones with today's. States that
// are switched off leave, and the rest take their room.
export function DueList({ rows, states, today, all, picked, empty, onPick, onAll }: { rows: Row[]; states: DueState[]; today: string; all: boolean; picked?: Picked; empty: ReactNode; onPick: (picked: Picked, e: MouseEvent) => void; onAll: () => void }) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  const views = useTranslations("agreements.views");
  const labelOf = useStateLabel(today);
  const about: Record<DueState, [title: string, lead: string]> = {
    overdue: [status("overdue"), t("overdueLead")],
    due: [`${status("due")} · ${formatDate(today).slice(0, 5)}`, t("todayLead")],
    upcoming: [status("upcoming"), t("upcomingLead", { days: DUE_AHEAD })],
    paid: [t("paidTitle"), t("paidLead")],
  };
  const calm = rows.every((r) => r.main.state === "paid") && !states.length;
  const columns = COLUMNS.map((column) => column.filter((s) => (calm ? s === "paid" && rows.length > 0 : !states.length || states.includes(s))));
  const single = columns.filter((c) => c.length).length === 1;
  let n = 0; // cards appear in the order they are read

  return (
    <div className="@container">
      {calm && empty}
      <div className="grid items-start gap-3 @lg:grid-flow-col @lg:[grid-auto-columns:minmax(0,1fr)]">
        <AnimatePresence initial={false} mode="popLayout">
          {columns.map(
            (column, i) =>
              column.length > 0 && (
                <motion.div key={i} layout="position" exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={GLIDE} className="grid min-w-0 gap-3">
                  <AnimatePresence initial={false} mode="popLayout">
                    {column.map((state) => {
                      const mine = rows.filter((r) => r.main.state === state);
                      const shown = all ? mine : mine.slice(0, CARDS);
                      return (
                        <motion.section
                          key={state}
                          layout
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, transition: { duration: 0.1 } }}
                          transition={GLIDE}
                          style={{ borderRadius: 14 }}
                          className={`border bg-canvas p-2 ${state === "due" ? STATE.due.line : "border-line"}`}
                        >
                          <motion.header layout="position" transition={GLIDE} className="@container mb-2 border-b border-line px-1.5 pt-1 pb-2">
                            <span className="flex items-baseline gap-2">
                              <span aria-hidden className={`size-2 shrink-0 -translate-y-px rounded-full ${STATE[state].dot}`} />
                              <h3 className="min-w-0 flex-1 text-sm leading-tight font-semibold tracking-normal">
                                {about[state][0]} ({mine.length})
                              </h3>
                              <span className={`text-xs font-medium whitespace-nowrap tabular-nums ${STATE[state].sum}`}>
                                {formatUzs(sum(mine.map((r) => r.main.amount)))}
                                <span className="hidden text-[10px] opacity-80 @[14rem]:inline"> UZS</span>
                              </span>
                            </span>
                            <span className="mt-0.5 block pl-4 text-[11px] leading-snug text-dim text-pretty">{about[state][1]}</span>
                          </motion.header>
                          {mine.length === 0 && <p className="py-5 text-center text-xs text-dim">{t("nobody")}</p>}
                          <ul className={`grid gap-2 ${single ? "@sm:grid-cols-2 @lg:grid-cols-3" : ""}`}>
                            {shown.map((row) => {
                              const { main } = row;
                              const label = labelOf(main);
                              const isPicked = picked?.id === row.id;
                              return (
                                <motion.li key={row.id} layout="position" transition={GLIDE} className="card-in @container min-w-0" style={{ animationDelay: `${Math.round(160 * (1 - 0.8 ** n++))}ms` }}>
                                  <button
                                    type="button"
                                    aria-pressed={isPicked}
                                    onClick={(e) => onPick({ id: row.id, seq: main.seq }, e)}
                                    className={`press relative block w-full rounded-xl border bg-raised p-2.5 text-left [--press:0.985] hover:brightness-120 ${STATE[state].line}`}
                                  >
                                    {isPicked && <motion.span aria-hidden layoutId="ring-list" transition={SPRING} className="absolute -inset-px" style={{ borderRadius: 12, boxShadow: "inset 0 0 0 2px #ffffff" }} />}
                                    <span className="flex items-start gap-2">
                                      <Mark name={row.customerName} state={state} className="size-8 text-[11px]" />
                                      <span className="min-w-0 flex-1 leading-tight">
                                        <span title={row.customerName} className="block truncate text-[13px] font-semibold">
                                          {row.customerName}
                                        </span>
                                        <span className="mt-0.5 block truncate text-[11px] text-dim">
                                          №{row.number} · {row.disputed && <span className="text-warn">{views("disputed")} · </span>}
                                          {row.product}
                                        </span>
                                      </span>
                                      <StateBadge state={state} className="hidden @[15.5rem]:inline-block">
                                        {label}
                                      </StateBadge>
                                    </span>
                                    <span className="mt-2 flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line pt-1.5">
                                      <span className="hidden text-[11px] text-dim tabular-nums @[15.5rem]:inline">{main.paidOn ? t("paidOn", { date: formatDate(main.paidOn) }) : t("deadline", { date: formatDate(main.dueDate) })}</span>
                                      {/* In a narrow column the badge comes down here, so the name has room. */}
                                      <StateBadge state={state} className="inline-block @[15.5rem]:hidden">
                                        {label}
                                      </StateBadge>
                                      <span className="ml-auto text-[13px] font-semibold whitespace-nowrap tabular-nums">
                                        {formatUzs(main.amount)} <span className="text-[10px]">UZS</span>
                                      </span>
                                    </span>
                                  </button>
                                </motion.li>
                              );
                            })}
                          </ul>
                          {shown.length < mine.length && (
                            <button type="button" onClick={onAll} className="press mt-2 min-h-9 w-full rounded-lg text-xs font-medium text-dim hover:bg-inset hover:text-white">
                              {t("more", { count: mine.length - shown.length })}
                            </button>
                          )}
                        </motion.section>
                      );
                    })}
                  </AnimatePresence>
                </motion.div>
              ),
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
