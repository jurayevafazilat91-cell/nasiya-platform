// npm run shots -- home sign-in app app/pos app/agreements/{agreement}
// One picture per page in .local/shots: desktop and phone, Uzbek and Russian side by side. Also reports
// errors in the browser's console and pages wider than the screen, so often no picture has to be opened.
// "home" is the landing page; "app" is the start page of a synthetic store kept in the development
// database; {agreement}, {customer}, {product} and {sale} are its records. No leading slash: Git Bash
// would turn it into a Windows path. Chrome: CHROME_PATH, else the usual place on Windows.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import sharp from "sharp";

type Demo = { email: string; password: string; slug: string; ids: Record<string, string> };

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const BASE = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("shots works with a local site only");
const DEMO = ".local/shots.json";
const OUT = ".local/shots";
const VIEWS = [
  { name: "desktop", width: 1280, height: 800, mobile: false },
  { name: "phone", width: 390, height: 844, mobile: true },
];
const MAX_HEIGHT = 1800;

const pages = process.argv.slice(2);
if (!pages.length) throw new Error("usage: npm run shots -- home app app/pos ...");
mkdirSync(OUT, { recursive: true });

const auth = (path: string, body: object) =>
  fetch(`${BASE}/api/auth/${path}`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify(body) });
const cookiesOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]);

async function createDemo(): Promise<Demo> {
  const id = randomBytes(4).toString("hex");
  const demo: Demo = { email: `shots-${id}@example.test`, password: randomBytes(18).toString("base64url"), slug: `shots-${id}`, ids: {} };
  const signUp = await auth("sign-up/email", { name: "Demo Sotuvchi", email: demo.email, password: demo.password });
  if (!signUp.ok) throw new Error(`sign-up: ${signUp.status} ${await signUp.text()}`);
  const { user } = (await signUp.json()) as { user: { id: string } };

  const { createTenantForOwner, getMembership } = await import("@/server/services/tenancy");
  const { createProduct, searchForSale } = await import("@/server/services/catalog");
  const { createCustomer } = await import("@/server/services/customers");
  const { completeSale, getSale } = await import("@/server/services/sales");
  const { addMonthsClamped, businessDate } = await import("@/lib/dates");
  const { withCheckDigit } = await import("@/lib/imei");
  await createTenantForOwner({ userId: user.id, storeName: "Demo Texnika", slug: demo.slug });
  const actor = await getMembership(user.id, demo.slug);
  if (!actor) throw new Error("the demo store was not created");

  const product = await createProduct(
    actor,
    { name: "Demo Phone 12", brand: "Demo", category: "Telefon", isSerialized: true, warrantyMonths: 12 },
    { name: "128GB", sku: "DP-128", barcode: null, price: 3_000_000n, cost: 2_400_000n },
  );
  const [variant] = await searchForSale(actor, "DP-128");
  const customer = await createCustomer(actor, { fullName: "Demo Mijoz", phone: "998900000001", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } });
  const customerId = (customer as { id: string }).id;
  const line = () => ({ variantId: variant.variantId, serial: withCheckDigit(`35${String(Date.now() + Math.floor(Math.random() * 1e6)).slice(-12)}`), qty: 1, discount: 0n });
  const key = () => randomUUID().replaceAll("-", "");
  await completeSale(actor, { type: "cash", method: "cash", lines: [line()], idempotencyKey: key() });
  const sale = await completeSale(actor, {
    type: "installment",
    customerId,
    lines: [line()],
    idempotencyKey: key(),
    terms: { markup: 600_000n, downPayment: 600_000n, count: 6, firstDue: addMonthsClamped(businessDate(), 1), downMethod: "cash" },
  });
  const agreement = (await getSale(actor, sale.id)).agreement;
  demo.ids = { product: product.id, customer: customerId, sale: sale.id, ...(agreement && { agreement: agreement.id }) };
  writeFileSync(DEMO, JSON.stringify(demo));
  return demo;
}

// Past the seller's code (D-052), as if it had been typed.
async function openCabinet(cookies: string[]) {
  const { auth: server } = await import("@/server/auth/auth");
  const { createPin, PIN_COOKIE, unlockSession } = await import("@/server/auth/pin");
  const session = await server.api.getSession({ headers: new Headers({ cookie: cookies.join("; ") }) });
  if (!session) throw new Error("the demo seller is not signed in");
  return `${PIN_COOKIE}=${(await createPin(session, "285714")) ?? (await unlockSession(session.session.id))}`;
}

async function signIn(): Promise<{ demo: Demo; cookies: string[] }> {
  if (existsSync(DEMO)) {
    const demo = JSON.parse(readFileSync(DEMO, "utf8")) as Demo;
    const r = await auth("sign-in/email", { email: demo.email, password: demo.password });
    if (r.ok) return { demo, cookies: [...cookiesOf(r), await openCabinet(cookiesOf(r))] };
    rmSync(DEMO); // the development database was reset
  }
  await createDemo();
  return signIn();
}

function stop(child: ChildProcess) {
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else if (child.pid) process.kill(-child.pid, "SIGKILL");
}

const up = () => fetch(`${BASE}/sign-in`, { signal: AbortSignal.timeout(20_000) }).then((r) => r.ok, () => false);
const own: ChildProcess[] = [];
const profile = mkdtempSync(join(tmpdir(), "shots-"));
try {
  if (!(await up())) {
    own.push(spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", new URL(BASE).port || "3000"], { stdio: "ignore", detached: process.platform !== "win32" }));
    for (let i = 0; !(await up()); i++) {
      if (i > 60) throw new Error("the development server did not start: run `npm run dev` to see why");
      await sleep(1000);
    }
  }
  const { demo, cookies } = pages.some((p) => p.startsWith("app")) ? await signIn() : { demo: null, cookies: [] };

  const chromePath = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const root = process.getuid?.() === 0; // Chrome refuses its sandbox to root, which the cloud thread is
  own.push(spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", ...(root ? ["--no-sandbox"] : []), "about:blank"], { stdio: "ignore", detached: process.platform !== "win32" }));
  const portFile = join(profile, "DevToolsActivePort");
  for (let i = 0; !existsSync(portFile); i++) {
    if (i > 100) throw new Error(`Chrome did not start: ${chromePath}`);
    await sleep(200);
  }
  await sleep(200);
  const port = readFileSync(portFile, "utf8").split("\n")[0];
  const [tab] = ((await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[]).filter((t) => t.type === "page");
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)));

  let id = 0;
  const waiting = new Map<number, (m: { result?: unknown; error?: { message: string } }) => void>();
  let loaded = () => {};
  let problems: string[] = [];
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(String(data));
    if (m.id) waiting.get(m.id)?.(m);
    else if (m.method === "Page.loadEventFired") loaded();
    else if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") problems.push(`${m.params.entry.text} ${m.params.entry.url ?? ""}`);
  };
  const send = <T,>(method: string, params: object = {}) =>
    new Promise<T>((resolve, reject) => {
      waiting.set(++id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result as T)));
      socket.send(JSON.stringify({ id, method, params }));
    });
  await Promise.all(["Page", "Runtime", "Log", "Network"].map((d) => send(`${d}.enable`)));

  let failed = false;
  for (const page of pages) {
    // Public pages are seen signed out: with a session they lead to the store.
    await send("Network.clearBrowserCookies");
    for (const cookie of page.startsWith("app") ? cookies : []) {
      const [name, ...value] = cookie.split("=");
      await send("Network.setCookie", { url: BASE, name, value: value.join("="), httpOnly: true });
    }
    const path = page === "home" ? "" : page.replace(/^app(?=\/|$)/, `app/${demo?.slug}`).replace(/\{(\w+)\}/g, (_, k: string) => demo?.ids[k] ?? `no-${k}`);
    const shots: Buffer[] = [];
    problems = [];
    for (const view of VIEWS) {
      await send("Emulation.setDeviceMetricsOverride", { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile });
      for (const locale of ["uz", "ru"]) {
        await send("Network.setCookie", { url: BASE, name: "locale", value: locale });
        const load = new Promise<void>((resolve) => (loaded = resolve));
        await send("Page.navigate", { url: `${BASE}/${path}` });
        await Promise.race([load, sleep(30_000)]);
        await sleep(1500); // the start page's entrance animation ends within a second
        const { result } = await send<{ result: { value: { width: number; height: number } } }>("Runtime.evaluate", {
          expression: "({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })",
          returnByValue: true,
        });
        if (result.value.width > view.width) problems.push(`${view.name} ${locale}: the page is ${result.value.width - view.width}px wider than the screen`);
        const height = Math.min(Math.max(result.value.height, view.height), MAX_HEIGHT);
        const { data } = await send<{ data: string }>("Page.captureScreenshot", { captureBeyondViewport: true, clip: { x: 0, y: 0, width: view.width, height, scale: 1 } });
        shots.push(await sharp(Buffer.from(data, "base64")).resize({ width: view.mobile ? 390 : 800 }).png().toBuffer());
      }
    }
    const sizes = await Promise.all(shots.map((s) => sharp(s).metadata()));
    let left = 0;
    const placed = shots.map((input, i) => ({ input, top: 0, left: (left += i ? sizes[i - 1].width + 12 : 0) }));
    const file = `${OUT}/${page.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "")}.png`;
    await sharp({ create: { width: left + sizes.at(-1)!.width, height: Math.max(...sizes.map((s) => s.height)), channels: 3, background: "#777" } })
      .composite(placed)
      .png()
      .toFile(file);
    console.log(`${file}${problems.length ? "" : "  no console errors, fits the screen"}`);
    for (const p of new Set(problems)) console.log(`  ! ${p.split("\n")[0].slice(0, 300)}`);
    failed ||= problems.length > 0;
  }
  socket.close();
  process.exitCode = failed ? 1 : 0;
} finally {
  own.forEach(stop);
  await sleep(300);
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit();
