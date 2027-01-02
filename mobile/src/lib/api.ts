import type { z } from "zod";
import { unpack } from "@/lib/wire";
import type { accountOps, sellerOps, storeOps, visitorOps } from "@/server/app-api";

// The site's side is server/app-api.ts; the types of questions and answers come from there.

type StoreOps = typeof storeOps;
type Ops = StoreOps & typeof sellerOps & typeof accountOps & typeof visitorOps;
export type StoreOp = keyof StoreOps;
export type Ask<K extends keyof Ops> = z.input<Ops[K]["input"]>;
export type Answer<K extends keyof Ops> = Awaited<ReturnType<Ops[K]["run"]>>;

export const SITE = process.env.EXPO_PUBLIC_SITE ?? "https://nasiya-platform.nasiya-uz.workers.dev";
const base = process.env.EXPO_OS === "web" ? "" : SITE; // metro.config.js

// What opens the store. The code's token stays in memory only: an app that was closed asks for the code again, like a
// browser window (D-052).
export const keys: { token: string | null; pin: string | null; slug: string | null } = { token: null, pin: null, slug: null };

// The site's refusal. `code` and the values of `fields` are keys of the "errors" texts.
export class Refused extends Error {
  constructor(
    readonly code: string,
    readonly fields: Record<string, string> = {},
    readonly data?: unknown,
  ) {
    super(code);
  }
}

let shut: (code: "signedOut" | "locked") => void = () => {};
export const onShut = (then: typeof shut) => (shut = then);

const WAIT = 25_000;
const LONG = 100_000; // a long list on a photo is read for up to 80 seconds (server/ai/config.ts)

async function post(op: string, input: object): Promise<unknown> {
  const { token, pin, slug } = keys;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), op === "readGoods" ? LONG : WAIT);
  let status: number;
  let body: { error?: string; fieldErrors?: Record<string, string>; data?: unknown } | null;
  try {
    const r = await fetch(`${base}/api/m/${op}`, {
      method: "POST",
      credentials: "omit", // no cookies: the keys go in the headers
      signal: stop.signal,
      headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }), ...(pin && { "x-nasiya-pin": pin }) },
      body: JSON.stringify({ slug: slug ?? undefined, input }),
    });
    status = r.status;
    body = unpack(await r.text()) as typeof body;
  } catch {
    throw new Refused("offline");
  } finally {
    clearTimeout(timer);
  }
  if (status === 200) return body;
  // An answer to a question asked with older keys must not close what has been opened since.
  if ((status === 401 || status === 423) && token === keys.token && pin === keys.pin) shut(status === 401 ? "signedOut" : "locked");
  throw new Refused(body?.fieldErrors ? "fields" : (body?.error ?? "noAnswer"), body?.fieldErrors, body?.data);
}

export const ask = <K extends keyof Ops>(op: K, input: Ask<K>) => post(op, input as object) as Promise<Answer<K>>;
