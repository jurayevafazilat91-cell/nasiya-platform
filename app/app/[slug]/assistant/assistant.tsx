"use client";

import { ArrowUp, ArrowUpRight, CalendarClock, HandCoins, ImagePlus, PackagePlus, SquarePen, TrendingUp, X } from "lucide-react";
import { Red_Hat_Mono } from "next/font/google";
import { useTranslations } from "next-intl";
import { type ClipboardEvent, type DragEvent, type FormEvent, type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { STAR, Stars } from "@/components/stars";
import type { Facts } from "@/lib/assistant";
import { DUE_AHEAD } from "@/lib/dashboard";
import { sendPhoto } from "@/lib/photo";
import { factsAction } from "./actions";
import { Answer, type Kind, NAME, type Reply } from "./answers";
import { GoodsAnswer, type GoodsReply } from "./goods";
import { useDictation, useVoice, VoiceButton, VoiceLang, VoiceStatus, VoiceWave } from "./voice";

// Sums stand in the mono sister of the site's typeface, as in the owner's picture. Loaded when the window opens.
const mono = Red_Hat_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap", preload: false });

// A photo of goods is a question too; `settled` when its list is added or there is none.
type Question = { id: number; kind: Kind | "goods"; text: string; reply?: Reply; photo?: string; goods?: GoodsReply; settled?: boolean };

// The ready questions, in the colours of what they ask about (due-state.ts).
const READY = [
  { kind: "today", Icon: HandCoins, tone: "bg-today/12 text-today" },
  { kind: "ahead", Icon: CalendarClock, tone: "bg-ahead/25 text-brand-200" },
  { kind: "biggest", Icon: TrendingUp, tone: "bg-late/25 text-[#ffb3ad]" },
] as const;

// The store's assistant (DECISIONS D-040, D-041, D-054): a button in the bottom corner and a window along the right
// edge. It opens empty. The ready questions are answered from the store's own figures, a free one by a model (D-045).
// `stamp` is new whenever something was written and the store drawn again.
export function Assistant({ slug, stamp }: { slug: string; stamp: string }) {
  const t = useTranslations("assistant");
  const goods = useTranslations("goods");
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const talk = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const photos = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<Question[]>([]);
  const [dropping, setDropping] = useState(false);
  const [facts, setFacts] = useState<Facts | "failed">(); // undefined: on their way
  const able = useVoice();
  const voice = useDictation(field, open);

  const beside = () => matchMedia("(width >= 64rem)").matches;
  // Ready to type on a computer; on a phone the keyboard would jump up over the answer.
  const settle = () => (beside() ? field : title).current!.focus({ preventScroll: true });
  const load = useCallback(() => factsAction(slug).then(setFacts, () => setFacts("failed")), [slug]);
  const reload = () => {
    setFacts(undefined);
    load();
  };
  const ask = (kind: Kind, text: string) => {
    voice.drop();
    setAsked((now) => [...now, { id: Date.now(), kind, text }]);
    settle(); // what was pressed goes away with the question
  };
  const change = (id: number, to: Partial<Question>) => setAsked((now) => now.map((q) => (q.id === id ? { ...q, ...to } : q)));
  const askFreely = (text: string) => {
    const id = Date.now(); // not a place in the list: the list may start again before the answer comes
    setAsked((now) => [...now, { id, kind: "free", text }]);
    fetch(`/api/assistant/${slug}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text }) })
      .then((r) => r.json() as Promise<Reply>)
      .catch((): Reply => ({ error: "failed" }))
      .then((reply) => change(id, { reply }));
  };
  // Photos of a supplier's document: picked, dropped on the window or pasted. Another file gets the answer that it
  // could not be read.
  const show = (files: FileList) => {
    voice.drop();
    const sent = [...files].map((file, i): Question & { file: File } => ({ id: Date.now() + i, kind: "goods", text: file.name, photo: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined, file }));
    setAsked((now) => [...now, ...sent]);
    for (const { id, file } of sent) sendPhoto<GoodsReply>(`/api/goods/${slug}`, file).then((read) => change(id, { goods: read, settled: "error" in read || read.kind === "other" }));
    settle();
  };
  const drag = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault(); // or the browser would open the picture instead of the store
    setDropping(e.type === "dragover");
    if (e.type === "drop") show(e.dataTransfer.files);
  };
  const paste = (e: ClipboardEvent) => {
    // A table copied from Word or Excel brings a picture of itself along with its text.
    if (!e.clipboardData.files.length || e.clipboardData.types.includes("text/plain")) return;
    e.preventDefault();
    show(e.clipboardData.files);
  };
  const clear = () => {
    for (const q of asked) if (q.photo) URL.revokeObjectURL(q.photo);
    setAsked([]);
    reload(); // a payment may have come in since the last time
  };
  const again = () => {
    voice.drop();
    field.current!.value = "";
    clear();
    settle();
  };
  const close = () => dialog.current!.close();
  const toggle = () => {
    const panel = dialog.current!;
    if (panel.open) return close();
    // Goods that are read but not added yet must not be lost with a closed window.
    if (asked.some((q) => q.kind === "goods" && !q.settled)) reload();
    else clear();
    // Beside the page on a computer, so both can be used; over it on a phone, which has no room for two.
    if (beside()) panel.show();
    else panel.showModal();
    settle();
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
  const enter = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.currentTarget.form!.requestSubmit();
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

  const talking = asked.length > 0;
  const busy = asked.some((q) => (q.kind === "free" ? !q.reply : q.kind === "goods" ? !q.goods : !facts));
  const ready = READY.map((r) => ({ ...r, text: t(`ask.${r.kind}`, { days: DUE_AHEAD }) }));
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
        <div data-talk={talking || undefined} data-busy={busy || undefined} data-drop={dropping || undefined} onDragOver={drag} onDrop={drag} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDropping(false)} onPaste={paste} className="tally-room flex flex-col">
          <span aria-hidden className="tally-light" />
          <span aria-hidden className="tally-sign">
            <svg viewBox="0 0 24 24">
              <g className="tally-star">
                <path d={STAR} transform="translate(1.5 4) scale(.75)" fill="#fff" />
              </g>
              <path d={STAR} transform="translate(16 1) scale(.3)" className="fill-today" />
            </svg>
          </span>

          <header className="relative flex h-16 shrink-0 items-center gap-1 pr-3 pl-4">
            <h2 ref={title} id="assistant-title" tabIndex={-1} className="tally-name mr-auto flex items-center gap-2 text-[17px] font-semibold outline-none">
              {NAME}
              <span className="rounded-full border border-brand-400/50 bg-brand-500/20 px-1.5 py-px font-sans text-[10px] font-bold tracking-wide text-brand-200">PRO</span>
            </h2>
            {talking && (
              <button type="button" onClick={again} aria-label={t("again")} title={t("again")} className={`appear ${ICON}`}>
                <SquarePen aria-hidden className="size-4.5" />
              </button>
            )}
            <button type="button" onClick={close} aria-label={t("close")} title={t("close")} className={ICON}>
              <X aria-hidden className="size-5" />
            </button>
          </header>

          <div className="relative min-h-0 flex-1">
            <div ref={talk} role="log" aria-label={t("talk")} className="tally-talk calendar-scroll absolute inset-0 space-y-7 overflow-y-auto overscroll-contain px-4 pt-4 pb-6">
              {asked.map((q) => (
                <article key={q.id} className="appear space-y-5 not-first:last:min-h-full">
                  {q.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a picture from this device
                    <img src={q.photo} alt={goods("photo")} className="ml-auto max-h-44 max-w-[60%] rounded-[20px] rounded-br-md border border-brand-400/30 object-cover object-top" />
                  ) : (
                    <p className="ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md border border-brand-400/30 bg-brand-500/30 px-4 py-2.5 text-sm leading-snug font-medium break-words whitespace-pre-line">{q.text}</p>
                  )}
                  {q.kind === "goods" ? <GoodsAnswer slug={slug} reply={q.goods} onDone={() => change(q.id, { settled: true })} /> : <Answer slug={slug} kind={q.kind} reply={q.reply} facts={facts} onAsk={ask} onRetry={reload} />}
                </article>
              ))}
            </div>
            <div hidden={talking} className="tally-idle calendar-scroll absolute inset-0 flex flex-col overflow-y-auto px-3 pb-2">
              <h3 className="px-4 text-center text-2xl leading-tight font-medium text-balance">{t("hello")}</h3>
              <ul className="mt-auto grid gap-2 pt-6">
                {[...ready, { kind: "goods", text: goods("button"), Icon: PackagePlus, tone: "bg-up/12 text-up" } as const].map(({ kind, text, Icon, tone }) => (
                  <li key={kind}>
                    <button type="button" onClick={() => (kind === "goods" ? photos.current!.click() : ask(kind, text))} className="press group flex w-full items-center gap-3 rounded-2xl border border-white/7 bg-white/4 p-2.5 text-left text-sm font-medium text-soft [--press:0.985] hover:border-brand-400/40 hover:bg-white/7 hover:text-white">
                      <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-[11px] ${tone}`}>
                        <Icon className="size-4.5" />
                      </span>
                      <span className="min-w-0 flex-1">{text}</span>
                      <ArrowUpRight aria-hidden className="mr-1 size-4 shrink-0 text-faint transition-colors group-hover:text-white" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <footer className="relative shrink-0 space-y-2 px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {talking && (
              <div className="appear -mx-3 flex gap-1.5 overflow-x-auto mask-r-from-[calc(100%-2rem)] py-1 pr-8 pl-3 [scrollbar-width:none]">
                {ready.map(
                  ({ kind, text, Icon }) =>
                    kind !== asked.at(-1)!.kind && (
                      <button key={kind} type="button" onClick={() => ask(kind, text)} className="press inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/7 bg-white/4 px-3 text-xs font-medium text-soft hover:border-brand-400/40 hover:bg-white/7 hover:text-white max-lg:min-h-10">
                        <Icon aria-hidden className="size-3.5 text-brand-300" />
                        {text}
                      </button>
                    ),
                )}
              </div>
            )}
            <VoiceStatus {...voice} />
            <form onSubmit={submit} data-listening={voice.state === "on" || undefined} className="tally-ask group/ask flex flex-wrap items-end gap-1.5 p-2">
              {/* 16 px on a phone: Safari zooms into a smaller field. */}
              <textarea
                ref={field}
                name="question"
                rows={1}
                autoComplete="off"
                enterKeyHint="send"
                maxLength={300}
                onKeyDown={enter}
                aria-label={t("placeholder", { name: NAME })}
                placeholder={voice.state === "on" ? t("voice.on") : t("placeholder", { name: NAME })}
                className={`field-sizing-content max-h-32 min-w-0 grow resize-none bg-transparent px-2.5 py-2 text-base leading-snug outline-none placeholder:text-faint lg:text-[15px] ${able ? "basis-full" : "basis-0"}`}
              />
              <input
                ref={photos}
                type="file"
                accept="image/*"
                multiple
                aria-label={goods("button")}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files!.length) show(e.target.files!);
                  e.target.value = ""; // the same photo may be tried again
                }}
              />
              <button type="button" onClick={() => photos.current!.click()} aria-label={goods("button")} title={goods("button")} className={`shrink-0 ${ICON}`}>
                <ImagePlus aria-hidden className="size-4.5" />
              </button>
              {able && (
                <>
                  <VoiceLang {...voice} />
                  <VoiceWave {...voice} />
                  <VoiceButton {...voice} />
                </>
              )}
              {/* Grey until there is something to send. */}
              <button aria-label={t("send")} title={t("send")} className="press grid size-9 shrink-0 place-items-center rounded-full bg-brand-500 text-white hover:brightness-120 group-has-[:placeholder-shown]/ask:bg-white/7 group-has-[:placeholder-shown]/ask:text-faint max-lg:size-10">
                <ArrowUp aria-hidden className="size-4.5" strokeWidth={2.25} />
              </button>
            </form>
          </footer>
        </div>
      </dialog>
    </>
  );
}

const ICON = "press grid size-9 place-items-center rounded-full text-dim hover:bg-white/8 hover:text-white max-lg:size-10";
