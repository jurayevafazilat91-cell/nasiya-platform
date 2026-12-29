"use client";

import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { type MouseEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { EASE_OUT, SPRING } from "@/components/motion";
import { CALENDAR_DAYS, DUE_BACK, initials } from "@/lib/dashboard";
import { addDays, daysBetween, formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { type Bar, type Picked, type Row, STATE, useStateLabel } from "./due-state";

const never = () => () => {};
const COLUMN = 2.7; // rem, the least a day takes; today takes two

// Another two weeks arrive from the side they lie on; the grid carries its bars.
const slide = {
  enter: (side: number) => ({ x: `${side * 6}%`, opacity: 0 }),
  shown: { x: 0, opacity: 1 },
  exit: (side: number) => ({ x: `${side * -6}%`, opacity: 0, pointerEvents: "none" as const, transition: { duration: 0.12 } }),
};

// Fifteen days, a row per agreement (lib/dashboard calendarRows). The day that is pressed widens until the
// names in it fit. A phone scrolls the days sideways.
export function DueCalendar({
  rows,
  first,
  aim,
  side,
  today,
  from,
  to,
  months,
  weekdays,
  picked,
  onPick,
  onMove,
}: {
  rows: Row[];
  first: string;
  aim: string; // where the seller is going: other days than `first` while those are being loaded
  side: number; // where the days on screen came from: -1 earlier, 1 later, 0 the calendar has just opened
  today: string;
  from: string;
  to: string;
  months: { day: string; label: string }[];
  weekdays: string[]; // from `from` on; named on the server, browsers do not all know Uzbek
  picked?: Picked;
  onPick: (picked: Picked, e: MouseEvent) => void;
  onMove: (first: string) => void;
}) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  const labelOf = useStateLabel(today);
  const scroller = useRef<HTMLDivElement>(null);
  const [wideDay, setWideDay] = useState<string | null>(null);
  const hydrated = useSyncExternalStore(never, () => true, () => false);

  const home = addDays(today, -DUE_BACK);
  const latest = addDays(to, 1 - CALENDAR_DAYS);
  const now = daysBetween(first, today);
  const wide = wideDay ? daysBetween(first, wideDay) : -1;
  // The month in the middle; today's while today is on screen where the calendar opens.
  const month = months.findLastIndex((m) => m.day <= (aim === home ? today : addDays(aim, 7)));
  const go = (day: string) => onMove(day < from ? from : day > latest ? latest : day);

  // On a phone the calendar opens with tomorrow at the right edge: the late ones and today are in sight.
  // The server cannot scroll, so its page is shifted to the same place by a margin.
  useLayoutEffect(() => {
    const el = scroller.current!;
    const tomorrow = el.querySelector<HTMLElement>(`[data-day="${addDays(today, 1)}"]`);
    el.scrollLeft = first === home && tomorrow ? tomorrow.offsetLeft + tomorrow.offsetWidth - el.clientWidth : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when other days appear, not at midnight
  }, [first, hydrated]);

  const widening = wide >= 0 && wide < CALENDAR_DAYS;
  const widths = Array.from({ length: CALENDAR_DAYS }, (_, i) => (i === wide ? 4.2 : i === now ? (widening ? 2.2 : 2) : 1));

  const textOf = (row: Row, bar: Bar) => {
    if (bar.start < bar.end) return `${row.customerName} · ${labelOf(bar)}`;
    if (bar.start === wide) return row.customerName;
    return bar.state === "due" ? status("due") : null;
  };

  return (
    <div className="@container overflow-clip rounded-xl border border-line bg-canvas">
      <div className="flex items-center gap-1 px-2 pt-1.5">
        <label className="relative flex items-center rounded-lg text-sm font-semibold transition-colors hover:bg-inset">
          <span className="sr-only">{t("month")}</span>
          <select
            value={month}
            onChange={(e) => go(Number(e.target.value) === months.findLastIndex((m) => m.day <= today) ? home : months[Number(e.target.value)].day)}
            className="field-sizing-content cursor-pointer appearance-none rounded-lg bg-transparent py-2 pr-7 pl-2"
          >
            {months.map((m, i) => (
              <option key={m.day} value={i} className="bg-panel">
                {m.label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-1.5 size-4 text-dim" />
        </label>
        {([-1, 1] as const).map((s) => {
          const Icon = s < 0 ? ChevronLeft : ChevronRight;
          const label = t(s < 0 ? "earlier" : "later");
          return (
            <button key={s} type="button" aria-label={label} title={label} disabled={aim === (s < 0 ? from : latest)} onClick={() => go(addDays(aim, s * 14))} className="press grid size-9 place-items-center rounded-lg text-dim hover:bg-inset hover:text-white disabled:opacity-35">
              <Icon aria-hidden className="size-4" />
            </button>
          );
        })}
        <span className="ml-auto pr-1.5 text-right text-[11px] leading-tight text-dim">{t("namesHint")}</span>
      </div>

      <motion.div ref={scroller} layoutScroll aria-busy={aim !== first} className="calendar-scroll overflow-x-auto overflow-y-hidden overscroll-x-contain transition-opacity duration-200 aria-busy:opacity-50 aria-busy:delay-150">
        {/* overflow-x-clip: the days that slide in and out must not widen what can be scrolled. */}
        <div className="relative overflow-x-clip" style={{ minWidth: `${COLUMN * (CALENDAR_DAYS + 1)}rem`, marginLeft: hydrated ? undefined : `min(0px, calc(100cqw - ${COLUMN * (DUE_BACK + 3)}rem))` }}>
          <AnimatePresence mode="popLayout" initial={false} custom={side}>
            <motion.div
              key={first}
              custom={side}
              variants={slide}
              initial="enter"
              animate="shown"
              exit="exit"
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="day-columns relative"
              style={{ gridTemplateColumns: widths.map((w) => `${w}fr`).join(" ") }}
            >
              <div aria-hidden className="pointer-events-none absolute inset-0 grid [grid-template-columns:inherit]">
                {widths.map((_, i) => (
                  <span key={i} className={`transition-colors duration-300 ${i === now ? "bg-ahead/15 shadow-[inset_1px_0_var(--color-ahead),inset_-1px_0_var(--color-ahead)] [--color-ahead:rgb(93_54_246/0.3)]" : i ? "border-l border-line/45" : ""} ${i === wide && i !== now ? "bg-white/[0.035]" : ""}`} />
                ))}
              </div>
              <div className="relative grid [grid-template-columns:inherit]">
                {widths.map((_, i) => {
                  const day = addDays(first, i);
                  return (
                    <button
                      key={day}
                      type="button"
                      data-day={day}
                      aria-pressed={i === wide}
                      aria-label={formatDate(day)}
                      aria-current={i === now ? "date" : undefined}
                      onClick={() => setWideDay(i === wide ? null : day)}
                      className={`press flex min-w-0 flex-col items-center gap-0.5 py-1.5 text-xs leading-tight font-semibold tabular-nums [--press:0.95] ${i === now ? "rounded-t-lg bg-ahead" : "rounded-lg hover:bg-white/5 aria-pressed:text-brand-200"}`}
                    >
                      <span className={`text-[11px] font-normal capitalize ${i === now ? "" : "text-dim"}`}>{weekdays[daysBetween(from, day) % 7]}</span>
                      {Number(day.slice(8))}
                    </button>
                  );
                })}
              </div>
              <div className="relative min-h-56 [grid-template-columns:inherit]">
                {rows.length === 0 && <p className="absolute inset-0 grid place-items-center text-sm text-dim">{t("noPayments")}</p>}
                <AnimatePresence initial={false}>
                  {rows.map((row, n) => (
                    <motion.div
                      key={row.id}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0, pointerEvents: "none", transition: { duration: 0.2, ease: EASE_OUT, opacity: { duration: 0.1 } } }}
                      transition={{ duration: 0.25, ease: EASE_OUT }}
                      className="grid border-t border-line/60 [grid-template-columns:inherit]"
                    >
                      {row.bars.map((bar) => {
                        const text = textOf(row, bar);
                        const isPicked = picked?.id === row.id && picked.seq === bar.seq;
                        const label = `${row.customerName}, №${row.number}, ${formatUzs(bar.amount)} UZS, ${labelOf(bar)}${bar.paidOn ? "" : `, ${t("dueOn", { date: formatDate(bar.dueDate) })}`}`;
                        return (
                          <button
                            key={bar.seq}
                            type="button"
                            aria-pressed={isPicked}
                            aria-label={label}
                            title={label}
                            onClick={(e) => onPick({ id: row.id, seq: bar.seq }, e)}
                            className={`press relative mx-0.5 my-1 flex h-7 min-w-0 items-center rounded-full text-left text-[11.5px] font-semibold [--press:0.985] hover:brightness-115 max-sm:h-9 ${side === 0 ? "bar-draw" : ""} ${STATE[bar.state].fill}`}
                            style={{ gridColumn: `${bar.start + 1} / ${bar.end + 2}`, gridRow: 1, animationDelay: `calc(var(--draw-from, 150ms) + ${Math.round(160 * (1 - 0.8 ** n))}ms)` }}
                          >
                            {isPicked && <motion.span aria-hidden layoutId={`ring-${first}`} transition={SPRING} className="absolute -inset-0.5" style={{ borderRadius: 99, boxShadow: "inset 0 0 0 2px #ffffff" }} />}
                            {/* Stays in sight while its bar is scrolled past the edge. */}
                            <span className="sticky left-1 flex max-w-full min-w-0 items-center gap-1.5 px-1">
                              <span className={`grid size-5.5 shrink-0 place-items-center rounded-full text-[10px] ${bar.state === "paid" ? "bg-up/15 text-up" : bar.state === "due" ? "bg-black/15" : "bg-black/25"}`}>{initials(row.customerName)}</span>
                              {text ? <span className={`truncate ${bar.start < bar.end ? "pr-1.5" : "-ml-0.5"}`}>{text}</span> : bar.state === "paid" && !widening && <Check aria-hidden className="-ml-1.5 size-2.5 shrink-0 text-up" strokeWidth={3.5} />}
                            </span>
                          </button>
                        );
                      })}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
