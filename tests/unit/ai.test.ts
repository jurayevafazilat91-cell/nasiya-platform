import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assistantContext, assistantFacts, onlyKnownNumbers, withoutPeople } from "@/lib/assistant";

const env = vi.hoisted(() => ({}) as Record<string, string>);
vi.mock("@/lib/env", () => ({ env }));
const cloudflare = vi.hoisted(() => ({ ai: undefined as undefined | { run: (...args: unknown[]) => Promise<unknown> } }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => {
    if (!cloudflare.ai) throw new Error("not on Cloudflare");
    return { env: { AI: cloudflare.ai } };
  },
}));

const prompt = { system: "rules", user: "question" };
const groq = (text: string) => Response.json({ choices: [{ message: { content: text } }] });
const gemini = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text: "hidden", thought: true }, { text }] } }] });
const refused = (status: number, body = "", headers = {}) => new Response(body, { status, headers });

let calls: { host: string; init: RequestInit }[];
let answers: Record<string, () => Response | Promise<Response>>;
let callAi: typeof import("@/server/ai/router").callAi;
const ask = (accept: (text: string) => boolean = () => true) => callAi("chat", prompt, accept);
const hosts = () => calls.map((c) => c.host.split(".")[1]);
const GROQ = "api.groq.com";
const GEMINI = "generativelanguage.googleapis.com";

beforeEach(async () => {
  vi.resetModules(); // forgets which providers rest
  ({ callAi } = await import("@/server/ai/router"));
  Object.assign(env, { GROQ_API_KEY: "gsk_secret", GEMINI_API_KEY: "gem_secret" });
  cloudflare.ai = undefined;
  calls = [];
  answers = { [GROQ]: () => groq("from groq"), [GEMINI]: () => gemini("from gemini") };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const { host } = new URL(url);
    calls.push({ host, init });
    return answers[host]();
  });
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("callAi", () => {
  it("takes the first model's answer", async () => {
    expect(await ask()).toEqual({ ok: true, text: "from groq", model: "qwen/qwen3.8-27b" });
    expect(calls).toHaveLength(1);
  });

  it("skips a provider without a key, and says when none is connected", async () => {
    delete env.GROQ_API_KEY;
    expect(await ask()).toMatchObject({ text: "from gemini" });
    delete env.GEMINI_API_KEY;
    expect(await ask()).toEqual({ ok: false, error: "off" });
    cloudflare.ai = { run: async () => ({ response: "from workers" }) };
    expect(await ask()).toMatchObject({ text: "from workers" });
  });

  it.each([401, 402, 403, 429])("goes on after %i and lets that provider rest", async (status) => {
    answers[GROQ] = () => refused(status);
    expect(await ask()).toMatchObject({ text: "from gemini" });
    await ask();
    expect(calls.filter((c) => c.host === GROQ)).toHaveLength(1);
  });

  it("asks again when the time the provider named is over", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    answers[GROQ] = () => refused(429, "", { "retry-after": "600" });
    await ask();
    vi.setSystemTime(Date.now() + 599_000);
    await ask();
    expect(calls.filter((c) => c.host === GROQ)).toHaveLength(1);
    vi.setSystemTime(Date.now() + 2_000);
    await ask();
    expect(calls.filter((c) => c.host === GROQ)).toHaveLength(2);
  });

  it("goes on after a fault, an empty answer and one that is not accepted, without a rest", async () => {
    for (const bad of [() => refused(503), () => groq(" "), () => groq("refused text"), () => Promise.reject(new TypeError("network"))]) {
      answers[GROQ] = bad;
      expect(await ask((text) => text !== "refused text")).toMatchObject({ text: "from gemini" });
    }
    expect(calls.filter((c) => c.host === GROQ)).toHaveLength(4);
  });

  it("stops at 400, which is our own mistake, but not at Google's 400 for a wrong key, a country or an account", async () => {
    answers[GROQ] = () => refused(400);
    expect(await ask()).toEqual({ ok: false, error: "failed" });
    expect(hosts()).toEqual(["groq"]);
    answers[GROQ] = () => refused(500);
    cloudflare.ai = { run: async () => ({ response: "from workers" }) };
    for (const body of ['{"reason":"API_KEY_INVALID"}', '{"error":{"code":400,"message":"User location is not supported for the API use.","status":"FAILED_PRECONDITION"}}']) {
      vi.resetModules();
      ({ callAi } = await import("@/server/ai/router"));
      calls = [];
      answers[GEMINI] = () => refused(400, body);
      expect(await ask()).toMatchObject({ text: "from workers" });
      await ask();
      expect(calls.filter((c) => c.host === GEMINI)).toHaveLength(1);
    }
  });

  it("ends when the task's time is over", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    answers[GROQ] = () => {
      vi.setSystemTime(Date.now() + 14_000);
      return refused(500);
    };
    expect(await ask()).toEqual({ ok: false, error: "failed" });
    expect(hosts()).toEqual(["groq"]);
  });

  it("lets Workers AI rest when the day's neurons are used up", async () => {
    answers[GROQ] = answers[GEMINI] = () => refused(500);
    const run = vi.fn(async () => Promise.reject(new Error("4006: you have used up your daily free allocation of 10,000 neurons")));
    cloudflare.ai = { run };
    await ask();
    await ask();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("writes neither keys nor the prompt into the log or the body", async () => {
    answers[GROQ] = () => refused(500, "question gsk_secret");
    await ask();
    const log = JSON.stringify(vi.mocked(console.log).mock.calls);
    expect(log).toContain("500");
    expect(log).not.toMatch(/secret|question|from gemini/);
    for (const { init } of calls) expect(init.body).not.toContain("secret");
  });
});

describe("what a model is told", () => {
  const people = [
    { name: "Karimov Ali", numbers: [3] },
    { name: "Ali Valiyev", numbers: [7, 9] },
    { name: "Gʻaniyeva Shahzoda", numbers: [] },
  ];
  it.each([
    ["Karimov Ali qancha qarz?", "№3 qancha qarz?"],
    ["Karimovning qarzi qancha", "№3 qarzi qancha"],
    ["Alidan qachon pul olaman?", "№3, №7, №9 qachon pul olaman?"],
    ["Сколько должен Каримов?", "Сколько должен №3?"],
    ["G'aniyeva Shaxzodaga yozaymi", "(mijoz) yozaymi"],
    ["+998 90 123-45-67 kimniki? 901234567 chi?", "(…) kimniki? (…) chi?"],
    ["110 000 000 soʻmdan katta qarz bormi?", "110 000 000 soʻmdan katta qarz bormi?"],
    ["Bugun olib kelganlar bormi?", "Bugun olib kelganlar bormi?"],
  ])("%s", (question, told) => expect(withoutPeople(question, people)).toBe(told));

  it("gets numbers, sums and dates, but no name and no phone", () => {
    const facts = assistantFacts(
      [{ id: "a", number: 12, disputed: true, customerId: "c", customerName: "Karimov Ali", phone: "998900000001", payments: [{ seq: 1, dueDate: "2026-12-20", amount: 1_200_000n, paidOn: null }] }],
      "2026-12-29",
      "Demo",
    );
    const text = assistantContext(facts, { salesTotal: 0n, salesCount: 0, collected: 0n, cash: 0n, receivable: 5_000_000n, overdue: 1_200_000n, overdueAgreements: 1, activeAgreements: 1 });
    expect(text.replaceAll("\u00a0", " ")).toContain("№12, 1 200 000 UZS, 2026-12-20, 9 days late, disputed");
    expect(text).not.toMatch(/Karimov|Ali|99890/);
  });
});

describe("what is believed of its answer", () => {
  const given = "Today: 2026-12-29\n№12, 1 200 000 UZS, 2026-12-20, 9 days late";
  it.each([
    ["№12 boʻyicha 1 200 000 soʻm, 9 kun kechikkan.", true],
    ["1.200.000 soʻm, muddati 20.12.2026.", true],
    ["Jami 1 300 000 soʻm.", false],
    ["№13 kechikkan.", false],
    ["Taxminan 1,2 mln soʻm.", false],
    ["Bu maʼlumot menda yoʻq.", true],
  ])("%s", (answer, believed) => expect(onlyKnownNumbers(answer, given)).toBe(believed));
});
