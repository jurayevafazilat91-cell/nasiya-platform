"use client";

import { CalendarDays, CircleCheck, Columns3, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type MouseEvent, type ReactNode, startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { EASE_OUT, SPRING } from "@/components/motion";
import { calendarRows, DUE_AHEAD, DUE_BACK, DUE_STATES, DUE_VIEW_COOKIE, type DueState, type DueView } from "@/lib/dashboard";
import { addDays, formatDate } from "@/lib/dates";
import { formatUzs, sum } from "@/lib/money";
import type { DueAgreement } from "@/server/services/reports";
import { calendarAction } from "./due-actions";
import { DueCalendar } from "./due-calendar";
import type { Flight } from "./due-card";
import { DueDetail } from "./due-detail";
import { DueList } from "./due-list";
import { type Ask, PayDialog, type Taken } from "./due-pay";
import { type Picked, STATE } from "./due-state";

const ICONS = { calendar: CalendarDays, list: Columns3 };
const ROWS = 14; // of the calendar, until "more" is pressed

// "Who has to pay": the calendar or the list, the states that filter both, and the payment that is picked.
// The view is kept in a cookie, so the server sends the right one from the first frame.
export function DueViews({
  slug,
  store,
  card,
  initial,
  today,
  from,
  to,
  agreements,
  months,
  weekdays,
  empty,
  children,
}: {
  slug: string;
  store: string;
  card: string;
  initial: DueView;
  today: string;
  from: string;
  to: string;
  agreements: DueAgreement[]; // of the days around today
  months: { day: string; label: string }[];
  weekdays: string[];
  empty: ReactNode; // the list when nobody has to pay
  children?: ReactNode;
}) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  const failed = useTranslations("assistant")("failed");
  const home = addDays(today, -DUE_BACK);
  const [view, setView] = useState(initial);
  const [moved, setMoved] = useState<{ first: string; side: number; agreements: DueAgreement[] } | null>(null); // null: around today
  const [aim, setAim] = useState<string>(); // the days asked for, until they come from the server
  const [lost, setLost] = useState(false); // they did not come
  const [states, setStates] = useState<DueState[]>([]); // none chosen: all of them
  const [picked, setPicked] = useState<Picked | null>(); // null: the details are closed
  const [dropped, setDropped] = useState<Ask>(); // on "recently paid", while the payment is asked about
  const [receipt, setReceipt] = useState<Taken & { agreementId: string }>();
  const [all, setAll] = useState(false);
  const [switched, setSwitched] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const before = useRef<number | null>(null);
  const flight = useRef<Flight>(undefined);
  const asked = useRef<string>(undefined); // the last of them: an answer about others comes too late

  useEffect(() => {
    document.cookie = `${DUE_VIEW_COOKIE}=${view}; path=/app; max-age=31536000; SameSite=Lax`;
  }, [view]);

  // What is below glides instead of jumping when the calendar or the list gets another height.
  const change = (update: () => void) => {
    before.current = box.current?.offsetHeight ?? null;
    update();
  };
  useLayoutEffect(() => {
    if (before.current === null) return;
    const el = box.current!;
    const old = before.current;
    before.current = null;
    for (const running of el.getAnimations()) running.cancel();
    const height = el.offsetHeight;
    if (old === height || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Cut off at the bottom only: the view that leaves keeps its place on the page, which may be above the box.
    const clipPath = "inset(-10rem -1rem 0)";
    el.animate([{ height: `${old}px`, clipPath }, { height: `${height}px`, clipPath }], { duration: 300, easing: `cubic-bezier(${EASE_OUT})` });
  });

  // The card that came to its new column has read it by now (due-card.tsx); one that comes later must not fly.
  useLayoutEffect(() => {
    flight.current = undefined;
  });

  const first = moved?.first ?? home;
  const homeRows = calendarRows(agreements, home, today);
  const open = homeRows.filter((r) => r.main.state !== "paid");
  const rows = first === home ? homeRows : calendarRows(moved!.agreements, first, today);
  const chosen = states.length ? rows.filter((r) => states.includes(r.main.state)) : rows;
  const shown = view === "calendar" && !all ? chosen.slice(0, ROWS) : chosen;
  // The most urgent one is open until another is picked; what is picked may be paid or filtered away.
  const row = picked === null ? undefined : (shown.find((r) => r.id === picked?.id) ?? shown[0]);
  const bar = (view === "calendar" && row?.id === picked?.id && row?.bars.find((b) => b.seq === picked?.seq)) || row?.main;
  const current = row && bar && { id: row.id, seq: bar.seq };

  const pick = (next: Picked, e: MouseEvent) => {
    flushSync(() => setPicked(next)); // the details may have been closed until now
    // From the keyboard: the details come after every other bar in the page.
    if (e.detail === 0) panel.current?.focus({ preventScroll: true });
  };
  const close = (e: MouseEvent) => {
    // From the keyboard: back to the bar the details were about.
    if (e.detail === 0) box.current!.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
    setPicked(null);
  };
  const add = (now: DueState[], state: DueState) => (now.length + 1 === DUE_STATES.length ? [] : [...now, state]);
  const toggle = (state: DueState) => change(() => setStates(states.includes(state) ? states.filter((s) => s !== state) : add(states, state)));
  // To "recently paid" and back: the card flies from where it is now.
  const carry = (id: string, update: () => void) => {
    const at = box.current?.querySelector(`[data-card="${id}"]`)?.getBoundingClientRect();
    flight.current = at && { id, left: at.left, top: at.top };
    change(update);
  };
  // Together with the new figures from the server, so the card is never seen in the wrong column. On a slow
  // connection the seller may have closed the question, dropped another card or left the list by then.
  const taken = ({ row, key }: Ask, payment: Taken) =>
    startTransition(() =>
      carry(row.id, () => {
        setDropped((now) => (now?.key === key ? undefined : now));
        setReceipt({ ...payment, agreementId: row.id });
        setPicked({ id: row.id, seq: row.main.seq });
        setStates((now) => (now.length && !now.includes("paid") ? add(now, "paid") : now));
      }),
    );
  const aimAt = (to?: string) => {
    asked.current = to;
    setAim(to);
    setLost(false);
  };
  const show = (v: DueView) =>
    v !== view &&
    change(() => {
      setView(v);
      setMoved(null);
      aimAt(undefined);
      setSwitched(true);
    });
  const arrive = (to: string, agreements: DueAgreement[]) => {
    aimAt(undefined);
    change(() => setMoved((now) => ({ first: to, side: to > (now?.first ?? home) ? 1 : -1, agreements })));
  };
  // The days on screen stay until the others are here, so an empty calendar always means that nobody has to pay.
  const move = (to: string) => {
    if (to === first) return aimAt(undefined);
    if (to === home) return arrive(to, agreements);
    aimAt(to);
    calendarAction(slug, to).then(
      (found) => asked.current === to && arrive(to, found),
      () => {
        if (asked.current !== to) return;
        aimAt(undefined);
        setLost(true);
      },
    );
  };

  return (
    <>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="relative">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={view} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.2 }} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h2 className="text-xl leading-tight font-medium">{t(view === "calendar" ? "calendarTitle" : "due")}</h2>
                <span title={t("toCollect")} className="rounded-full border border-ahead/55 bg-ahead/25 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums">
                  <span className="sr-only">{t("toCollect")}: </span>
                  {formatUzs(sum(open.map((r) => r.main.amount)))} UZS
                </span>
              </motion.div>
            </AnimatePresence>
          </div>
          <p className="mt-1 text-xs text-dim text-pretty">{open.length === 0 ? t("allPaidLead", { days: DUE_AHEAD }) : view === "calendar" ? t("calendarLead") : t("dueLead", { count: open.length, days: DUE_AHEAD })}</p>
        </div>
        <div role="group" aria-label={t("views.label")} className="flex shrink-0 rounded-[10px] border border-line bg-[#17161b] p-0.5">
          {(["calendar", "list"] as const).map((v) => {
            const Icon = ICONS[v];
            return (
              <button key={v} type="button" aria-pressed={v === view} onClick={() => show(v)} className="press relative rounded-lg px-3 py-2 text-xs font-medium text-dim hover:text-white aria-pressed:text-white">
                {v === view && <motion.span layoutId="due-view" transition={SPRING} className="card-inner absolute inset-0 rounded-lg!" />}
                <span className="relative flex items-center gap-1.5">
                  <Icon aria-hidden className="size-4" />
                  <span className="max-sm:sr-only">{t(`views.${v}`)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-line pb-4">
        <div role="group" aria-label={t("states")} className="contents">
          <button type="button" aria-pressed={!states.length} onClick={() => states.length && change(() => setStates([]))} className={`${CHIP} border-line aria-pressed:border-ahead/60 aria-pressed:bg-ahead/25 aria-pressed:text-white`}>
            {t("all")}
            <span className="tabular-nums opacity-70">{rows.length}</span>
          </button>
          {DUE_STATES.map((s) => {
            const mine = rows.filter((r) => r.main.state === s);
            const on = states.includes(s);
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => toggle(s)} className={`${CHIP} ${on ? STATE[s].badge : states.length ? "border-line opacity-60 hover:opacity-100" : STATE[s].line}`}>
                <span aria-hidden className={`size-2 rounded-full ${STATE[s].dot}`} />
                <span className="tabular-nums">
                  {status(s)} ({mine.length})
                </span>
                {view === "list" && <span className={`tabular-nums max-sm:hidden ${STATE[s].sum}`}>{formatUzs(sum(mine.map((r) => r.main.amount)))}</span>}
              </button>
            );
          })}
        </div>
        {view === "calendar" ? (
          <button type="button" onClick={() => move(home)} className={`${CHIP} ml-auto border-ahead/55 bg-ahead/25 text-white`}>
            <CalendarDays aria-hidden className="size-3.5 text-brand-300" />
            {t("todayIs", { date: formatDate(today) })}
          </button>
        ) : (
          <span className={`${CHIP} pointer-events-none border-line text-white`}>
            <CalendarDays aria-hidden className="size-3.5 text-brand-300" />
            {t("todayIs", { date: formatDate(today) })}
          </span>
        )}
      </div>
      {children}
      {lost && (
        <p role="alert" className="mb-3 rounded-xl bg-warn/10 px-4 py-3 text-sm text-warn">
          {failed}
        </p>
      )}

      <div ref={box} className="relative">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={view} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: "none", transition: { duration: 0.12 } }} transition={{ duration: 0.2 }} className={switched ? "switched" : undefined}>
            {view === "calendar" ? (
              <DueCalendar rows={shown} first={first} aim={aim ?? first} side={moved?.side ?? 0} today={today} from={from} to={to} months={months} weekdays={weekdays} picked={current} onPick={pick} onMove={move} />
            ) : (
              <DueList rows={shown} states={states} today={today} all={all} picked={current} dropped={dropped?.row.id} flight={flight} empty={empty} onPick={pick} onAll={() => change(() => setAll(true))} onDrop={(row) => carry(row.id, () => setDropped({ row, key: crypto.randomUUID() }))} />
            )}
          </motion.div>
        </AnimatePresence>
        {shown.length < chosen.length && (
          <button type="button" onClick={() => setAll(true)} className="press mt-1 min-h-10 w-full rounded-lg text-sm font-medium text-dim hover:bg-inset hover:text-white">
            {t("more", { count: chosen.length - shown.length })}
          </button>
        )}
      </div>

      {/* Sticks to the bottom of the window, so what was pressed at the top of a long list is answered in sight. */}
      <AnimatePresence initial={false}>
        {row && bar && (
          <motion.div
            ref={panel}
            tabIndex={-1}
            role="region"
            aria-live="polite"
            aria-label={row.customerName}
            initial={CLOSED}
            animate={{ height: "auto", marginTop: 12, opacity: 1 }}
            exit={{ ...CLOSED, pointerEvents: "none" }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            className="sticky bottom-(--clear) wide:bottom-3 z-10 overflow-clip rounded-xl border border-line bg-raised shadow-[0_-10px_30px_-12px_rgb(0_0_0/0.7)] outline-none"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={`${row.id} ${bar.seq}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, pointerEvents: "none", transition: { duration: 0.1 } }} transition={{ duration: 0.2, ease: EASE_OUT }} className="p-3 sm:p-4">
                <DueDetail slug={slug} store={store} card={card} today={today} row={row} bar={bar} />
                {receipt?.agreementId === row.id && (
                  <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-up/10 px-3 py-2 text-sm font-medium text-up">
                    <CircleCheck aria-hidden className="size-4 shrink-0" />
                    {t("taken", { sum: formatUzs(receipt.amount) })}
                    <Link href={`/app/${slug}/payments/${receipt.id}`} className="ml-auto rounded underline underline-offset-4 hover:text-white">
                      {t("receipt")}
                    </Link>
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
            <button type="button" onClick={close} aria-label={t("detailClose")} className="press absolute top-1 right-1 grid size-10 place-items-center rounded-lg text-dim hover:bg-white/10 hover:text-white sm:top-2 sm:right-2 sm:size-8">
              <X aria-hidden className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <PayDialog slug={slug} today={today} ask={dropped} onClose={() => dropped && carry(dropped.row.id, () => setDropped(undefined))} onTaken={taken} />

      <p className="mt-4 text-xs text-dim text-pretty">{t(view === "calendar" ? "calendarHint" : "listHint")}</p>
    </>
  );
}

const CLOSED = { height: 0, marginTop: -2, opacity: 0 }; // -2: the panel's own border, so it leaves no step behind
const CHIP = "press inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap max-sm:min-h-10 max-sm:px-3";
