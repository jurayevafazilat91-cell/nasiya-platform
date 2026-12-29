"use client";

import { Mic, Square } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";

// Chrome's own recogniser; TypeScript does not know it yet.
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
};
const recogniser = () => (globalThis as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;
const never = () => () => {};
// Only Chrome: there the voice goes to Google, as the owner agreed and the text below the button says (D-050).
// Other browsers have the same function but send the voice to somebody else, or have it and it does not work.
export const useVoice = () => useSyncExternalStore(never, () => !!recogniser() && !!(navigator as { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands.some((b) => b.brand === "Google Chrome"), () => false);

const LANGS = { uz: "uz-UZ", ru: "ru-RU" };
type Lang = keyof typeof LANGS;
export type VoiceState = "on" | "heard" | "silent" | "denied" | "failed";

// Writes what the seller says into the field and never sends it: a misheard number would be another customer's.
export function useDictation(field: RefObject<HTMLInputElement | null>, open: boolean) {
  const locale = useLocale();
  const [lang, setLang] = useState<Lang>(locale === "ru" ? "ru" : "uz");
  const [state, setState] = useState<VoiceState>();
  const now = useRef<Recognition>(undefined);
  const drop = () => {
    now.current?.abort();
    now.current = undefined; // what still comes from it is not listened to
    setState(undefined);
  };
  useEffect(() => {
    if (!open) return;
    return () => {
      now.current?.abort();
      now.current = undefined;
      setState(undefined);
    };
  }, [open]);

  const press = () => {
    if (state === "on") return now.current?.stop();
    const mine = new (recogniser()!)();
    const before = field.current!.value.trim();
    let end: VoiceState = "silent";
    mine.lang = LANGS[lang]; // not the keyboard's language
    mine.interimResults = true;
    mine.onresult = ({ results }) => {
      if (now.current !== mine) return;
      const heard = Array.from(results, (r) => r[0].transcript.trim()).join(" ").trim();
      if (!heard) return;
      field.current!.value = `${before} ${heard}`.trim().slice(0, field.current!.maxLength);
      end = "heard";
    };
    mine.onerror = ({ error }) => {
      if (end !== "heard" && error !== "no-speech") end = error === "not-allowed" || error === "service-not-allowed" ? "denied" : "failed";
    };
    mine.onend = () => {
      if (now.current !== mine) return;
      now.current = undefined;
      setState(end);
    };
    now.current = mine;
    setState("on");
    mine.start();
  };
  const choose = (next: Lang) => {
    drop();
    setLang(next);
  };
  return { lang, state, press, choose, drop };
}
type Dictation = ReturnType<typeof useDictation>;

export function VoiceButton({ state, press }: Dictation) {
  const t = useTranslations("assistant.voice");
  const on = state === "on";
  const label = t(on ? "stop" : "start");
  return (
    <button type="button" onClick={press} aria-pressed={on} aria-label={label} title={label} className={`press grid size-9 shrink-0 place-items-center rounded-xl max-lg:size-10 ${on ? "bg-late text-white motion-safe:animate-pulse" : "bg-white/6 text-soft hover:bg-white/10 hover:text-white"}`}>
      {on ? <Square aria-hidden className="size-3.5 fill-current" /> : <Mic aria-hidden className="size-4.5" />}
    </button>
  );
}

export function VoiceNote({ lang, state, choose }: Dictation) {
  const t = useTranslations("assistant.voice");
  return (
    <div className="flex items-center gap-2.5">
      <div role="group" aria-label={t("lang")} className="flex shrink-0 rounded-lg border border-line p-0.5">
        {(["uz", "ru"] as const).map((l) => (
          <button key={l} type="button" onClick={() => choose(l)} aria-pressed={l === lang} aria-label={t(l)} title={t(l)} className={`press min-h-7 min-w-9 rounded-md text-xs font-semibold uppercase max-lg:min-h-9 max-lg:min-w-10 ${l === lang ? "bg-brand-500/30 text-white" : "text-dim hover:text-white"}`}>
            {l}
          </button>
        ))}
      </div>
      <p role="status" className={`text-[11px] leading-snug ${state === "denied" || state === "failed" || state === "silent" ? "text-today" : state ? "text-soft" : "text-dim"}`}>
        {t(state ?? "privacy")}
      </p>
    </div>
  );
}
