"use client";

import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { EASE_OUT } from "@/components/motion";
import { Avatar } from "@/components/ui";
import { calendarLanes } from "@/lib/dashboard";
import { addDays, daysBetween, formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import type { CalendarItem } from "@/server/services/reports";
import { DueList, useDueLabel } from "./due-list";

type State = "overdue" | "due" | "upcoming" | "paid";
const STATES: Record<State, string> = {
  overdue: "bg-[#c8414f] text-white",
  due: "bg-warn text-[#1d1206]",
  upcoming: "bg-[#7a4fe0] text-white",
  paid: "bg-[#34333d] text-soft",
};
const stateOf = (i: CalendarItem): State => (i.paid ? "paid" : i.days > 0 ? "overdue" : i.days === 0 ? "due" : "upcoming");

const LANES = 8;
const EMPTY_LANES = 6; // a calendar with two payments still looks like a calendar
const never = () => () => {};
const at = (day: number) => `calc(var(--day) * ${day})`;

// Who pays when, one bar per payment (lib/dashboard calendarLanes). Fifteen days fit the card, fewer a
// phone; the rest is scrolled to. Pressing a bar opens its row of the list below the calendar.
export function DueCalendar({
  slug,
  from,
  to,
  today,
  lead,
  items,
  months,
  weekdays,
}: {
  slug: string;
  from: string;
  to: string;
  today: string;
  lead: number;
  items: (CalendarItem & { phoneText: string })[];
  months: { day: string; label: string }[];
  weekdays: string[]; // from `from` on; named on the server, browsers do not all know Uzbek
}) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  const labelOf = useDueLabel();
  const scroller = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [all, setAll] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const hydrated = useSyncExternalStore(never, () => true, () => false);
  const count = daysBetween(from, to) + 1;
  const now = daysBetween(from, today);
  const starts = months.map((m) => daysBetween(from, m.day));
  const [month, setMonth] = useState(() => starts.findLastIndex((s) => s <= now));

  const keyOf = (i: CalendarItem) => `${i.id} ${i.dueDate}`;
  const lanes = calendarLanes(items, from, lead);
  const shown = all ? lanes : lanes.slice(0, LANES);
  const open = items.find((i) => keyOf(i) === openKey);

  const column = () => scroller.current!.scrollWidth / count;
  // A block, not an expression: scrollTo returns a promise in new browsers, which an effect must not.
  const show = (day: number, behavior?: ScrollBehavior) => {
    scroller.current!.scrollTo({ left: day * column(), behavior });
  };
  // Today in the middle: the late ones to its left, the coming ones to its right.
  const showToday = (behavior?: ScrollBehavior) => show(now + 0.5 - scroller.current!.clientWidth / column() / 2, behavior);
  const moveBy = (days: number) => show(Math.round(scroller.current!.scrollLeft / column()) + days);
  const close = () => {
    setOpenKey(null);
    opener.current?.focus({ preventScroll: true });
  };

  // The server cannot scroll, so its page is shifted to the same place by a margin.
  useLayoutEffect(() => {
    if (hydrated) showToday("instant");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the calendar appears
  }, [hydrated]);
  // The opened row comes after every bar in the page, so focus goes there; on a phone it may also open
  // below the screen.
  const reveal = () => panel.current?.scrollIntoView({ block: "nearest" });
  useEffect(() => {
    if (!openKey) return;
    panel.current?.focus({ preventScroll: true });
    reveal();
  }, [openKey]);

  return (
    <div onKeyDown={(e) => e.key === "Escape" && openKey && close()}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <label className="relative -ml-2 flex items-center rounded-lg text-[17px] font-medium transition-colors hover:bg-inset">
          <span className="sr-only">{t("month")}</span>
          <select value={month} onChange={(e) => show(starts[Number(e.target.value)])} className="field-sizing-content cursor-pointer appearance-none rounded-lg bg-transparent py-2 pr-8 pl-2">
            {months.map((m, i) => (
              <option key={m.day} value={i} className="bg-panel text-base">
                {m.label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-2 size-4 text-dim" />
        </label>
        <div className="flex gap-1.5">
          <button type="button" aria-label={t("earlier")} title={t("earlier")} onClick={() => moveBy(-7)} className="btn size-10 p-0 max-sm:hidden">
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <button type="button" onClick={() => showToday()} className="btn min-h-10">
            {status("due")}
          </button>
          <button type="button" aria-label={t("later")} title={t("later")} onClick={() => moveBy(7)} className="btn size-10 p-0 max-sm:hidden">
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
      </div>

      <div className="@container -mx-5 border-b border-line sm:mx-0">
        <div
          ref={scroller}
          onScroll={(e) => {
            const middle = (e.currentTarget.scrollLeft + e.currentTarget.clientWidth / 2) / column();
            setMonth(starts.findLastIndex((s) => s <= middle));
          }}
          className="calendar-scroll overflow-x-auto overflow-y-hidden overscroll-x-contain"
        >
          <div className="relative [--day:max(2.75rem,calc(100cqw/15))]" style={{ width: at(count), marginLeft: hydrated ? undefined : `calc(50cqw - ${at(now + 0.5)})` }}>
            <div aria-hidden className="absolute inset-y-0 rounded-t-xl bg-brand-500/25" style={{ left: at(now), width: at(1) }} />
            <div aria-hidden className="relative grid" style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}>
              {Array.from({ length: count }, (_, i) => (
                <span key={i} className={`flex flex-col items-center gap-0.5 rounded-xl py-2 text-sm tabular-nums ${i === now ? "bg-[linear-gradient(180deg,#8a63e8,#6d40d2)] font-semibold" : i < now ? "text-faint" : "font-semibold"}`}>
                  <span className={`text-[11px] font-normal capitalize ${i === now ? "" : "text-faint"}`}>{weekdays[i % 7]}</span>
                  {Number(addDays(from, i).slice(8))}
                </span>
              ))}
            </div>
            {[...shown, ...Array<never[]>(Math.max(0, EMPTY_LANES - shown.length)).fill([])].map((lane, n) => (
              <div key={n} className="relative h-12 border-t border-line">
                {lane.map((bar) => {
                  const key = keyOf(bar);
                  const state = stateOf(bar);
                  const label = `${bar.customerName}, №${bar.number}, ${formatUzs(bar.amount)} UZS, ${labelOf(bar).text}, ${t("dueOn", { date: formatDate(bar.dueDate) })}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-expanded={key === openKey}
                      aria-label={label}
                      title={label}
                      onClick={(e) => {
                        opener.current = e.currentTarget;
                        setOpenKey(key === openKey ? null : key);
                      }}
                      className={`bar-draw press absolute inset-y-1 overflow-clip rounded-full text-left [--press:0.99] hover:brightness-115 aria-expanded:outline-2 aria-expanded:outline-offset-1 aria-expanded:outline-white ${STATES[state]}`}
                      style={{ left: `calc(${at(bar.start)} + 2px)`, width: `calc(${at(bar.end - bar.start + 1)} - 4px)`, animationDelay: `${0.15 + Math.min(n, LANES) * 0.04}s` }}
                    >
                      {state === "overdue" && <span aria-hidden className="late-stripes absolute inset-y-0 right-0" style={{ left: at(Math.max(0, bar.due - bar.start + 1)) }} />}
                      {/* Stays in sight while its bar is scrolled past the edge. */}
                      <span className="sticky left-1 flex w-fit max-w-full items-center gap-2 pr-4 pl-1">
                        {state === "paid" ? (
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-up/15 text-up">
                            <Check aria-hidden className="size-4" />
                          </span>
                        ) : (
                          <Avatar name={bar.customerName} size="sm" />
                        )}
                        <span className="min-w-0 leading-tight">
                          <span className="block truncate text-[13px] font-semibold">{bar.customerName}</span>
                          <span className="block truncate text-[11px] tabular-nums">{formatUzs(bar.amount)}</span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="open" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: EASE_OUT }} onAnimationComplete={reveal} className="overflow-hidden">
            <div ref={panel} tabIndex={-1} role="region" aria-label={open.customerName} className="card-inner mt-3 px-4 pt-2 pb-1 outline-none scroll-my-4 max-sm:-mx-2 max-sm:px-3">
              <div className="flex items-center justify-between text-xs text-dim">
                {t("dueOn", { date: formatDate(open.dueDate) })}
                <button type="button" aria-label={t("payClose")} onClick={close} className="press -mr-2 grid size-10 place-items-center rounded-lg hover:text-white">
                  <X aria-hidden className="size-4" />
                </button>
              </div>
              <DueList key={openKey} slug={slug} items={[open]} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-dim">
          {(["overdue", "due", "upcoming", "paid"] as const).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span aria-hidden className={`relative h-2.5 w-5 overflow-clip rounded-full ${STATES[s]}`}>{s === "overdue" && <span className="late-stripes absolute inset-0" />}</span>
              {status(s)}
            </li>
          ))}
        </ul>
        {lanes.length > LANES && !all && (
          <button type="button" onClick={() => setAll(true)} className="btn">
            {t("showAll", { count: items.length })}
          </button>
        )}
      </div>
    </div>
  );
}
