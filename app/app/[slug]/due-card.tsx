"use client";

import { animate, motion, useDragControls, useMotionValue, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { type MouseEvent, type PointerEvent as ReactPointerEvent, type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { EASE_OUT, SPRING } from "@/components/motion";
import { formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { Mark, type Row, STATE, StateBadge } from "./due-state";

export const GLIDE = { duration: 0.3, ease: EASE_OUT };
const HOLD = 250; // ms a finger rests on a card to take it; a swipe before that scrolls the page
const SLOP = 8; // px a resting finger may wander

export type Flight = { id: string; left: number; top: number } | undefined; // a card on its way to another column, where it was in the window

// An agreement in the list. One that is not paid can be carried to "recently paid" with a mouse or a finger;
// the keyboard's way is the payment form in the details.
export function DueCard({
  row,
  label,
  picked,
  lifted,
  entrance,
  delay,
  flight,
  onPick,
  onLift,
  onCarry,
  onDrop,
}: {
  row: Row;
  label: string;
  picked: boolean;
  lifted: boolean;
  entrance: boolean;
  delay: string;
  flight: RefObject<Flight>;
  onPick: (e: MouseEvent) => void;
  onLift: (up: boolean) => void;
  onCarry: (at: PointerEvent) => void;
  onDrop: (at: PointerEvent) => boolean; // false: not a place for it, it goes back
}) {
  const t = useTranslations("overview");
  const views = useTranslations("agreements.views");
  const still = useReducedMotion();
  const controls = useDragControls();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const item = useRef<HTMLLIElement>(null);
  const held = useRef(false); // by a finger: the page must not scroll under it
  const carried = useRef(false);
  const { main } = row;
  const { state } = main;
  const movable = state !== "paid";

  // Another column is another element: it starts where the old one was, under the pointer after a drop.
  // `layoutId` would start from the old place in the column instead.
  useLayoutEffect(() => {
    const el = item.current!;
    if (flight.current?.id !== row.id || still) return;
    const { left, top } = el.getBoundingClientRect();
    x.set(flight.current.left - left);
    y.set(flight.current.top - top);
    el.style.transform = `translate(${x.get()}px, ${y.get()}px)`; // Motion writes it only with its next frame
    animate(x, 0, GLIDE);
    animate(y, 0, GLIDE);
  }, [flight, row.id, still, x, y]);

  // React listens to touches passively, and a browser asks only the listeners that were there before the touch.
  useEffect(() => {
    const el = item.current!;
    const stay = (e: TouchEvent) => held.current && e.preventDefault();
    el.addEventListener("touchmove", stay, { passive: false });
    return () => el.removeEventListener("touchmove", stay);
  }, []);

  const press = (e: ReactPointerEvent) => {
    if (e.pointerType === "mouse") return controls.start(e, { distanceThreshold: 6 });
    const listening = new AbortController();
    const { signal } = listening;
    const hold = setTimeout(() => {
      held.current = true;
      onLift(true);
      controls.start(e);
    }, HOLD);
    const end = () => {
      clearTimeout(hold);
      listening.abort();
      if (held.current && !carried.current) onLift(false);
      held.current = false;
    };
    window.addEventListener("pointermove", (m) => !held.current && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > SLOP && end(), { signal });
    window.addEventListener("pointerup", end, { signal });
    window.addEventListener("pointercancel", end, { signal });
  };

  return (
    <motion.li
      ref={item}
      layout="position"
      data-card={row.id}
      transition={GLIDE}
      drag={movable}
      dragListener={false}
      dragControls={controls}
      dragMomentum={false}
      onPointerDown={movable ? press : undefined}
      onContextMenu={(e) => held.current && e.preventDefault()}
      onDragStart={() => {
        carried.current = true;
        onLift(true);
      }}
      onDrag={(e) => onCarry(e as PointerEvent)}
      onDragEnd={(e, { velocity }) => {
        carried.current = false;
        const dropped = e.type !== "pointercancel" && onDrop(e as PointerEvent);
        onLift(false);
        if (dropped) return;
        animate(x, 0, still ? { duration: 0 } : { type: "spring", duration: 0.4, bounce: 0.15, velocity: velocity.x });
        animate(y, 0, still ? { duration: 0 } : { type: "spring", duration: 0.4, bounce: 0.15, velocity: velocity.y });
      }}
      className={`@container min-w-0 select-none [-webkit-touch-callout:none] ${entrance ? "card-in" : ""} ${lifted ? "relative z-20" : ""}`}
      style={{ x, y, animationDelay: delay }}
    >
      <button
        type="button"
        aria-pressed={picked}
        onClick={onPick}
        className={`press relative block w-full rounded-xl border bg-raised p-2.5 text-left hover:brightness-120 ${movable ? "pointer-fine:cursor-grab pointer-fine:active:cursor-grabbing" : ""} ${lifted ? "shadow-[0_18px_40px_-8px_rgb(0_0_0/0.8)] [--press:1.03]" : "[--press:0.985]"} ${STATE[state].line}`}
      >
        {picked && <motion.span aria-hidden layoutId="ring-list" transition={SPRING} className="absolute -inset-px" style={{ borderRadius: 12, boxShadow: "inset 0 0 0 2px #ffffff" }} />}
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
}
