"use client";

import { ArrowUp, CalendarClock, RotateCw, TrendingUp, X } from "lucide-react";
import { Red_Hat_Mono } from "next/font/google";
import { useTranslations } from "next-intl";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { STAR, Stars } from "@/components/stars";
import type { Facts } from "@/lib/assistant";
import { DUE_AHEAD } from "@/lib/dashboard";
import { formatDateTime } from "@/lib/dates";
import { STATE } from "../due-state";
import { factsAction } from "./actions";
import { Answer, type Kind, NAME, type Reply, Sum } from "./answers";
import { useDictation, useVoice, VoiceButton, VoiceNote } from "./voice";

// Sums stand in the mono sister of the site's typeface, as in the owner's picture. Loaded when the window opens.
const mono = Red_Hat_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap", preload: false });

type Question = { id: number; kind: Kind; text: string; at: string; reply?: Reply };

// The store's assistant (DECISIONS D-040, D-041): a button in the bottom corner and a window along the right edge.
// The ready questions are answered from the store's own figures, a free one by a model (D-045).
// `stamp` is new whenever something was written and the store drawn again.
export function Assistant({ slug, stamp }: { slug: string; stamp: string }) {
  const t = useTranslations("assistant");
  const status = useTranslations("agreements.itemStatus");
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const talk = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<Question[]>([]);
  const [facts, setFacts] = useState<Facts | "failed">(); // undefined: on their way
  const able = useVoice();
  const voice = useDictation(field, open);

  const question = (id: number, kind: Kind, text: string) => ({ id, kind, text, at: formatDateTime(new Date()).slice(-5) });
  const ask = (kind: Kind, text: string) => setAsked((now) => [...now, question(now.length, kind, text)]);
  const load = useCallback(() => factsAction(slug).then(setFacts, () => setFacts("failed")), [slug]);
  const askFreely = (text: string) => {
    const id = Date.now(); // not a place in the list: the list may start again before the answer comes
    setAsked((now) => [...now, question(id, "free", text)]);
    fetch(`/api/assistant/${slug}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text }) })
      .then((r) => r.json() as Promise<Reply>)
      .catch((): Reply => ({ error: "failed" }))
      .then((reply) => setAsked((now) => now.map((q) => (q.id === id ? { ...q, reply } : q))));
  };
  const start = () => {
    setFacts(undefined);
    setAsked([question(0, "today", t("ask.today"))]);
    load();
  };
  const close = () => dialog.current!.close();
  const toggle = () => {
    const panel = dialog.current!;
    if (panel.open) return close();
    start(); // a payment may have come in since the last time
    // Beside the page on a computer, so both can be used; over it on a phone, which has no room for two.
    if (matchMedia("(width >= 64rem)").matches) panel.show();
    else panel.showModal();
    title.current!.focus();
    setOpen(true);
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = field.current!;
    const text = input.value.trim();
    if (!text) return input.focus();
    voice.drop(); // or the rest of the speech would fill the empty field again
    askFreely(text);
    input.value = "";
  };

  // A new question goes to the top of the window, with its answer below (`min-h-full` leaves it the room).
  useEffect(() => {
    const last = talk.current!.lastElementChild as HTMLElement | null;
    if (last && asked.length > 1) talk.current!.scrollTop = last.offsetTop - 16;
  }, [asked.length]);

  // A payment taken on the page beside changes the sums here too.
  useEffect(() => {
    if (dialog.current!.open) load();
  }, [stamp, load]);

  const known = typeof facts === "object" ? facts : undefined;
  return (
    <>
      {/* The open window lies over the button: out of the way of Tab, and focus still comes back to it. */}
      <button type="button" aria-haspopup="dialog" aria-expanded={open} tabIndex={open ? -1 : undefined} title={t("open")} onClick={toggle} className="group btn-violet fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 size-12 p-0 shadow-[0_0_28px_-2px_rgb(109_64_210/0.6),0_10px_30px_-8px_rgb(0_0_0/0.8)] lg:right-6 lg:bottom-6 print:hidden">
        <Stars className="size-6" />
        <span aria-hidden className="absolute top-0 right-0 size-3 rounded-full border-2 border-canvas bg-up" />
        {/* Only the round sign stays on the page, so it covers little of what scrolls under it. */}
        <span className="pointer-events-none absolute right-full mr-2.5 rounded-full border border-line bg-raised px-3 py-1.5 text-xs font-medium opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">{NAME}</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="assistant-title"
        onClose={() => setOpen(false)}
        onKeyDown={(e) => e.key === "Escape" && close()}
        // Over the page: pressed outside the window, or a link to a page of the store. Beside it the window stays.
        onClick={(e) => e.currentTarget.matches(":modal") && (e.target === e.currentTarget || (e.target as HTMLElement).closest("a[href^='/']")) && close()}
        className={`sheet side print:hidden ${mono.variable}`}
      >
        <div className="flex h-full flex-col">
          <header className="flex items-center gap-3 border-b border-line bg-linear-to-b from-[#1e1438] to-panel px-4 py-3.5">
            <span aria-hidden className="relative grid size-11 shrink-0 place-items-center rounded-[13px] bg-linear-to-br from-[#7a4ce0] to-brand-600 shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]">
              <svg viewBox="0 0 24 24" className="size-6">
                <path d={STAR} transform="translate(1.5 4) scale(.75)" fill="#fff" />
                <path d={STAR} transform="translate(16 1) scale(.3)" className="fill-today" />
              </svg>
              <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-panel bg-up" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 ref={title} id="assistant-title" tabIndex={-1} className="flex items-center gap-2 text-[17px] leading-tight font-semibold outline-none">
                {NAME}{" "}
                <span className="rounded-full border border-brand-500/60 bg-brand-500/20 px-1.5 py-px font-sans text-[10px] font-bold tracking-wide text-brand-200">PRO</span>
              </h2>
              <p className="mt-0.5 truncate text-xs text-dim">{t("lead")}</p>
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={start} aria-label={t("again")} title={t("again")} className={ICON}>
                <RotateCw aria-hidden className="size-4" />
              </button>
              <button type="button" onClick={close} aria-label={t("close")} title={t("close")} className={ICON}>
                <X aria-hidden className="size-4" />
              </button>
            </div>
          </header>

          <dl className="grid grid-cols-2 gap-2.5 border-b border-line bg-raised/60 px-4 py-3">
            {(["due", "overdue"] as const).map((state) => (
              <div key={state} className="grid min-w-0 gap-0.5 rounded-xl border border-line bg-canvas px-3 py-2">
                <dt className="flex items-center justify-between text-xs text-dim">
                  {status(state)}
                  <span aria-hidden className={`size-2 rounded-full ${STATE[state].dot}`} />
                </dt>
                <dd className={`truncate text-[15px] leading-tight ${STATE[state].sum}`}>{known ? <Sum value={known[state].total} /> : facts ? "—" : <span className="skeleton block h-[1.25em] w-24 animate-shimmer rounded" />}</dd>
                <dd className="text-xs text-dim">{known ? (state === "due" ? t("customers", { count: known.due.customers }) : t("agreements", { count: known.overdue.rows.length })) : "\u00a0"}</dd>
              </div>
            ))}
          </dl>

          <div ref={talk} role="log" aria-label={t("talk")} className="calendar-scroll relative flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
            {asked.map((q) => (
              <article key={q.id} className="appear space-y-3 not-first:last:min-h-full">
                <div className="flex flex-col items-end gap-1">
                  <p className="max-w-[85%] rounded-2xl rounded-br-sm border border-brand-500/70 bg-linear-150 from-brand-500 to-[#2e1e5c] px-3.5 py-2.5 text-sm leading-snug font-medium break-words">{q.text}</p>
                  <time className="font-mono text-[11px] text-dim">{q.at}</time>
                </div>
                <Answer slug={slug} kind={q.kind} reply={q.reply} facts={facts} onAsk={ask} onRetry={start} />
              </article>
            ))}
          </div>

          <footer className="space-y-2.5 border-t border-line px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => ask("ahead", t("ask.ahead", { days: DUE_AHEAD }))} className={CHIP}>
                <CalendarClock aria-hidden className="size-3.5 text-brand-300" />
                {t("ask.ahead", { days: DUE_AHEAD })}
              </button>
              <button type="button" onClick={() => ask("biggest", t("ask.biggest"))} className={CHIP}>
                <TrendingUp aria-hidden className="size-3.5 text-today" />
                {t("ask.biggest")}
              </button>
            </div>
            <form onSubmit={submit} className="flex items-center gap-1.5 rounded-2xl border border-line bg-canvas p-1.5 transition-[border-color,box-shadow] duration-150 focus-within:border-brand-400 focus-within:shadow-[0_0_0_3px_rgb(109_64_210/0.3)]">
              {/* 16 px on a phone: Safari zooms into a smaller field. */}
              <input ref={field} name="question" autoComplete="off" maxLength={300} aria-label={t("placeholder", { name: NAME })} placeholder={t("placeholder", { name: NAME })} className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-base outline-none placeholder:text-faint lg:text-sm" />
              {able && <VoiceButton {...voice} />}
              <button aria-label={t("send")} title={t("send")} className="btn-violet size-9 rounded-xl p-0 shadow-[0_0_18px_-4px_rgb(109_64_210/0.8)] max-lg:size-10">
                <ArrowUp aria-hidden className="size-4.5" />
              </button>
            </form>
            {able && <VoiceNote {...voice} />}
            <p className="text-[11px] leading-snug text-dim">{t("free.privacy")}</p>
          </footer>
        </div>
      </dialog>
    </>
  );
}

const ICON = "press grid size-9 place-items-center rounded-[10px] bg-white/6 text-dim hover:bg-white/10 hover:text-white max-lg:size-10";
const CHIP = "press inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-raised px-3 text-xs font-medium text-soft hover:text-white max-lg:min-h-10";
