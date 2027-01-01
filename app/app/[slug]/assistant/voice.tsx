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
// Only Chrome: there the voice goes to Google, as the owner agreed and the settings say (D-050, D-054).
// Other browsers have the same function but send the voice to somebody else, or have it and it does not work.
export const useVoice = () => useSyncExternalStore(never, () => !!recogniser() && !!(navigator as { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands.some((b) => b.brand === "Google Chrome"), () => false);

const LANGS = { uz: "uz-UZ", ru: "ru-RU" };
type Lang = keyof typeof LANGS;
export type VoiceState = "on" | "heard" | "silent" | "denied" | "failed";

// Writes what the seller says into the field and never sends it: a misheard number would be another customer's.
export function useDictation(field: RefObject<HTMLTextAreaElement | null>, open: boolean) {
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
    <button type="button" onClick={press} aria-pressed={on} aria-label={label} title={label} className={`press grid size-9 shrink-0 place-items-center rounded-full max-lg:size-10 ${on ? "bg-white text-canvas" : "text-soft hover:bg-white/8 hover:text-white"}`}>
      {on ? <Square aria-hidden className="size-3 fill-current" /> : <Mic aria-hidden className="size-4.5" />}
    </button>
  );
}

export function VoiceLang({ lang, choose }: Dictation) {
  const t = useTranslations("assistant.voice");
  return (
    <div role="group" aria-label={t("lang")} className="relative flex shrink-0 rounded-full bg-white/5 p-0.5">
      <span aria-hidden className={`absolute inset-y-0.5 left-0.5 w-10 rounded-full bg-white/12 transition-[translate] duration-200 ease-out ${lang === "ru" ? "translate-x-full" : ""}`} />
      {(["uz", "ru"] as const).map((l) => (
        <button key={l} type="button" onClick={() => choose(l)} aria-pressed={l === lang} aria-label={t(l)} title={t(l)} className={`press relative min-h-8 w-10 rounded-full text-[11px] font-semibold uppercase max-lg:min-h-9 ${l === lang ? "text-white" : "text-dim hover:text-white"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

// Moves while Chrome listens; it does not show how loud the voice is.
export function VoiceWave({ state }: Dictation) {
  return (
    <span aria-hidden className="flex h-9 min-w-0 flex-1 items-center justify-center gap-[3px] overflow-hidden max-lg:h-10">
      {state === "on" && Array.from({ length: 24 }, (_, i) => <i key={i} className="tally-wave" style={{ animationDelay: `${i * -110}ms` }} />)}
    </span>
  );
}

// Seen only when something went wrong; the rest is for a screen reader.
export function VoiceStatus({ state }: Dictation) {
  const t = useTranslations("assistant.voice");
  const wrong = state === "denied" || state === "failed" || state === "silent";
  return (
    <p role="status" className={wrong ? "px-2 text-xs leading-snug text-today" : "sr-only"}>
      {state && t(state)}
    </p>
  );
}
