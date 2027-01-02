import { QueryClient } from "@tanstack/react-query";
import { getLocales } from "expo-localization";
import { useSyncExternalStore } from "react";
import { type Answer, ask, keys, onShut, Refused, signInWith } from "~/lib/api";
import { load, save } from "~/lib/storage";

// Who is using the app and how far they have got: the account, then the cabinet's code, then the store.

export type Locale = "uz" | "ru";
type Store = Answer<"session">["stores"][number];
type State = {
  phase: "starting" | "offline" | "signedOut" | "noPin" | "locked" | "open";
  locale: Locale;
  name: string;
  email: string;
  stores: Store[];
  store: Store | null;
};

export const queries = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: (count, e) => count < 1 && e instanceof Refused && e.code === "offline" },
  },
});

let state: State = { phase: "starting", locale: getLocales()[0]?.languageCode === "ru" ? "ru" : "uz", name: "", email: "", stores: [], store: null };
const listeners = new Set<() => void>();
function set(change: Partial<State>) {
  state = { ...state, ...change };
  for (const tell of listeners) tell();
}
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};
export const useSession = () => useSyncExternalStore(subscribe, () => state);

function close(phase: "signedOut" | "locked") {
  keys.pin = null;
  queries.clear();
  if (phase === "locked") return set({ phase, stores: [], store: null });
  keys.token = keys.slug = null;
  set({ phase, name: "", email: "", stores: [], store: null });
  save("session", null).catch(() => {});
}
onShut(close);

// Asks the site where this seller stands.
async function enter() {
  const { name, email, pin, stores } = await ask("session", {});
  if (pin !== "open") return set({ phase: pin === "none" ? "noPin" : "locked", name, email });
  const last = await load("store");
  const store = stores.find((s) => s.slug === last) ?? stores[0] ?? null;
  keys.slug = store?.slug ?? null;
  set({ phase: "open", name, email, stores, store });
}

export async function start() {
  const locale = await load("locale").catch(() => null);
  if (locale === "uz" || locale === "ru") set({ locale });
  keys.token = await load("session").catch(() => null);
  if (!keys.token) return set({ phase: "signedOut" });
  // A refusal has closed the session already (onShut).
  await enter().catch((e) => e instanceof Refused && e.code === "signedOut" ? undefined : set({ phase: "offline" }));
}

export async function signIn(email: string, password: string) {
  keys.token = (await signInWith(email, password)).token;
  await save("session", keys.token);
  await enter();
}

export async function unlock(code: string) {
  keys.pin = (await ask("openPin", { currentPin: code })).token;
  await enter();
}

export async function choosePin(pin: string, pinAgain: string) {
  keys.pin = (await ask("createPin", { pin, pinAgain })).token;
  await enter();
}

// The screen closes at once, with or without the internet; the site closes an unused cabinet by itself.
export function lock() {
  ask("lock", {}).catch(() => {});
  close("locked");
}

export function signOut() {
  ask("signOut", {}).catch(() => {});
  close("signedOut");
}

export function openStore(store: Store) {
  keys.slug = store.slug;
  queries.clear();
  save("store", store.slug).catch(() => {});
  set({ store });
}

export function setLocale(locale: Locale) {
  save("locale", locale).catch(() => {});
  set({ locale });
}
