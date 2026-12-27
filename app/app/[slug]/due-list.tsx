"use client";

import { CircleCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { type MouseEvent, type ReactNode, type RefObject, useRef, useState } from "react";
import { DUE_AHEAD, type DueState } from "@/lib/dashboard";
import { formatDate } from "@/lib/dates";
import { formatUzs, sum } from "@/lib/money";
import { DueCard, type Flight, GLIDE } from "./due-card";
import { type Picked, type Row, STATE, useStateLabel } from "./due-state";

const COLUMNS: DueState[][] = [["overdue"], ["paid"], ["due", "upcoming"]]; // the owner's order
const CARDS = 6; // in a column, until "more" is pressed
const IN_SIGHT = 160; // px of "recently paid" to aim at; with less of it on the screen a place to drop comes up below

// Who has to pay as a board: late, those who have just paid, then today with the coming ones. States that
// are switched off leave, and the rest take their room. A card carried to "recently paid" stands there while
// the payment is asked about (`dropped`).
export function DueList({
  rows,
  states,
  today,
  all,
  picked,
  dropped,
  flight,
  empty,
  onPick,
  onAll,
  onDrop,
}: {
  rows: Row[];
  states: DueState[];
  today: string;
  all: boolean;
  picked?: Picked;
  dropped?: string;
  flight: RefObject<Flight>;
  empty: ReactNode;
  onPick: (picked: Picked, e: MouseEvent) => void;
  onAll: () => void;
  onDrop: (row: Row) => void;
}) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  const labelOf = useStateLabel(today);
  const root = useRef<HTMLDivElement>(null);
  const [lifted, setLifted] = useState<{ id: string; below: boolean }>();
  const [over, setOver] = useState(false);
  const [last, setLast] = useState<string>(); // the card that was carried last
  const about: Record<DueState, [title: string, lead: string]> = {
    overdue: [status("overdue"), t("overdueLead")],
    due: [`${status("due")} · ${formatDate(today).slice(0, 5)}`, t("todayLead")],
    upcoming: [status("upcoming"), t("upcomingLead", { days: DUE_AHEAD })],
    paid: [t("paidTitle"), t(lifted ? "dropHere" : "paidLead")],
  };
  const guest = rows.find((r) => r.id === dropped && r.main.state !== "paid");
  const calm = rows.every((r) => r.main.state === "paid") && !states.length;
  const columns = COLUMNS.map((column) => column.filter((s) => (calm ? s === "paid" && rows.length > 0 : !states.length || states.includes(s) || (guest && s === "paid"))));
  const single = columns.filter((c) => c.length).length === 1;
  let n = 0; // cards appear in the order they are read

  const lift = (id: string) => {
    const paid = root.current!.querySelector("[data-paid]")?.getBoundingClientRect();
    setLifted({ id, below: !paid || Math.min(paid.bottom, innerHeight - IN_SIGHT) - Math.max(paid.top, 0) < IN_SIGHT });
    setLast(id);
  };
  const isOver = (at: PointerEvent) =>
    [...root.current!.querySelectorAll("[data-drop]")].some((place) => {
      const { left, right, top, bottom } = place.getBoundingClientRect();
      return at.clientX >= left && at.clientX <= right && at.clientY >= top && at.clientY <= bottom;
    });

  return (
    <div ref={root} className="@container">
      {calm && empty}
      <div className="grid items-start gap-3 @lg:grid-flow-col @lg:[grid-auto-columns:minmax(0,1fr)]">
        <AnimatePresence initial={false} mode="popLayout">
          {columns.map((column, i) => {
            if (!column.length) return null;
            // In flight the whole column is above the others. In the hand only the card is (due-card.tsx): the place to
            // drop goes between it and the rest.
            const above = (cards: Row[]) => (!lifted && cards.some((r) => r.id === last) ? "relative z-5" : "");
            return (
              <motion.div
                key={i}
                layout="position"
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                transition={GLIDE}
                data-drop={column.includes("paid") || undefined}
                // "Recently paid" takes a card at any height of its column.
                className={`grid min-w-0 content-start gap-3 ${column.includes("paid") ? "self-stretch" : ""} ${above(rows.filter((r) => column.includes(r === guest ? "paid" : r.main.state)))}`}
              >
                <AnimatePresence initial={false} mode="popLayout">
                  {column.map((state) => {
                    const mine = rows.filter((r) => r.main.state === state);
                    const cards = guest && state === "paid" ? [guest, ...mine] : mine.filter((r) => r !== guest);
                    const shown = all ? cards : cards.slice(0, CARDS);
                    const target = state === "paid" && lifted;
                    return (
                      <motion.section
                        key={state}
                        layout
                        initial={guest ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, transition: { duration: 0.1 } }}
                        transition={GLIDE}
                        style={{ borderRadius: 14 }}
                        data-paid={state === "paid" || undefined}
                        className={`border p-2 transition-colors duration-150 ${target ? (over ? "border-up bg-up/15" : "border-dashed border-up/60 bg-up/5") : `bg-canvas ${state === "due" ? STATE.due.line : "border-line"}`} ${above(cards)}`}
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
                          <span className={`mt-0.5 block pl-4 text-[11px] leading-snug text-pretty ${target ? "text-up" : "text-dim"}`}>{about[state][1]}</span>
                        </motion.header>
                        {cards.length === 0 && <p className="py-5 text-center text-xs text-dim">{t("nobody")}</p>}
                        <ul className={`grid gap-2 ${single ? "@sm:grid-cols-2 @lg:grid-cols-3" : ""}`}>
                          {shown.map((row) => (
                            <DueCard
                              key={row.id}
                              row={row}
                              label={labelOf(row.main)}
                              picked={picked?.id === row.id}
                              lifted={lifted?.id === row.id}
                              entrance={row.id !== last}
                              delay={`${Math.round(160 * (1 - 0.8 ** n++))}ms`}
                              flight={flight}
                              onPick={(e) => onPick({ id: row.id, seq: row.main.seq }, e)}
                              onLift={(up) => (up ? lift(row.id) : setLifted(undefined))}
                              onCarry={(at) => setOver(isOver(at))}
                              onDrop={(at) => {
                                const here = isOver(at);
                                setOver(false);
                                if (here) onDrop(row);
                                return here;
                              }}
                            />
                          ))}
                        </ul>
                        {shown.length < cards.length && (
                          <button type="button" onClick={onAll} className="press mt-2 min-h-9 w-full rounded-lg text-xs font-medium text-dim hover:bg-inset hover:text-white">
                            {t("more", { count: cards.length - shown.length })}
                          </button>
                        )}
                      </motion.section>
                    );
                  })}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {/* On a phone the column is often off the screen: the place to drop comes to the bottom of the window. */}
      <div className="pointer-events-none sticky bottom-(--clear) wide:bottom-3 z-15">
        <AnimatePresence>
          {lifted?.below && (
            <motion.p
              data-drop
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12, transition: { duration: 0.15 } }}
              transition={{ duration: 0.2, ease: GLIDE.ease }}
              className={`absolute inset-x-0 bottom-0 flex h-28 items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-4 text-center text-sm font-medium text-pretty shadow-[0_-10px_30px_-12px_rgb(0_0_0/0.7)] transition-colors duration-150 ${over ? "border-up bg-[#1d4a3d] text-white" : "border-up/60 bg-[#18251f] text-up"}`}
            >
              <CircleCheck aria-hidden className="size-5 shrink-0" />
              {t("dropHere")}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
