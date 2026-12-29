import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assistantContext, assistantFacts, onlyKnownNumbers, withoutPeople } from "@/lib/assistant";

const env = vi.hoisted(() => ({}) as Record<string, string>);
vi.mock("@/lib/env", () => ({ env }));
// All three providers, whatever the site's own order is: these tests are about the router.
vi.mock("@/server/ai/config", async (original) => {
  const { TASKS, FLASH_LITE } = await original<typeof import("@/server/ai/config")>();
  const [first, ...rest] = TASKS.chat.chain;
  return { FLASH_LITE, TASKS: { chat: { ...TASKS.chat, chain: [first, FLASH_LITE, ...rest] } } };
});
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

it("sends what a person typed to no provider that trains on it", async () => {
  const { TASKS } = await vi.importActual<typeof import("@/server/ai/config")>("@/server/ai/config");
  expect(TASKS.chat.chain.map((m) => m.provider)).toEqual(["groq", "workers"]);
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
    { name: "Dilnoza Qodirova", numbers: [21] },
    { name: "Muhammad Yoʻldoshev", numbers: [22] },
    { name: "Alisherbek Umidjon", numbers: [23] },
    { name: "Ким Сергей", numbers: [24] },
    { name: "Li Viktor", numbers: [25] },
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
    ["Hozir jami qancha qarz bor?", "Hozir jami qancha qarz bor?"],
    ["Kim birinchi toʻlashi kerak?", "Kim birinchi toʻlashi kerak?"],
    ["Кто сегодня должен платить?", "Кто сегодня должен платить?"],
    ["Bu oy savdo qanday, 99 000 000 dan oshdimi?", "Bu oy savdo qanday, 99 000 000 dan oshdimi?"],
    ["2026-12-29 kuni 12 500 000 tushdimi?", "2026-12-29 kuni 12 500 000 tushdimi?"],
    ["kim sergeyning qarzi", "№24 qarzi"],
    ["Li Viktor qancha qarz?", "№25 qancha qarz?"],
    ["Выполнен ли план? Покажи нам, она заплатила?", "Выполнен ли план? Покажи нам, она заплатила?"],
    ["29/12/2026 da 1 200 000 tushdimi, 29.12.2026, 500?", "29/12/2026 da 1 200 000 tushdimi, 29.12.2026, 500?"],
    ["Umidga yozaymi", "№23 yozaymi"],
    ["Kimga bugun qoʻngʻiroq qilay?", "Kimga bugun qoʻngʻiroq qilay?"],
  ])("%s", (question, told) => expect(withoutPeople(question, people)).toBe(told));

  it.each("Karimovchi Karimovgacha KARIMOVGA Alijon Aliga Dilnozaxon Dilnozaga Дильнозе Дильнозы Кадырова Кадыровой Qodirov Юлдашев Юлдашеву Yuldashev Mukhammad Muxammadga Каримовым Shaxzodaxon Ганиева Kari\u200bmov Kari\u00admovga Ｋａｒｉｍｏｖ Yo´ldoshev Yo′ldoshev".split(" "))("hides %s", (word) => {
    expect(withoutPeople(`${word} qachon toʻlaydi?`, people)).toMatch(/^(№\d+(, №\d+)*|\(mijoz\)) qachon toʻlaydi\?$/);
  });

  it.each([
    "+998901234567", "998901234567", "901234567", "90.123.45.67", "(90) 123-45-67", "+998 (90) 123 45 67", "90\u2011123\u201145\u201167", "8 90 123 45 67", "123-45-67", "90/123/45/67", "90_123_45_67", "90·123·45·67", "90, 123, 45, 67", "９０１２３４５６７", "+998 90 1234 567", "90 12 34 567", "+7 916 123 45 67", "t.me/synthetic_user",
    "8600 1234 5678 9012", "8600123456789012", "AA1234567", "aa1234567", "AA 1234567", "31234567890123", "synthetic@example.test", "@synthetic_user",
  ])("cuts out %s", (secret) => {
    expect(withoutPeople(`${secret} kimniki?`, people)).toBe("(…) kimniki?");
    expect(withoutPeople(`Qarzi bor ${secret}ga`, people)).not.toMatch(/\d{3}|synthetic/);
  });

  it("answers at once for a store with thousands of customers", () => {
    const syllables = ["ba", "do", "ka", "li", "mo", "ni", "ra", "so", "tu", "ve"];
    const many = Array.from({ length: 5_000 }, (_, i) => ({ name: `${[...String(i).padStart(4, "0")].map((d) => syllables[+d]).join("")}v Test${i % 90}`, numbers: [i] }));
    withoutPeople("Bugun kimga qoʻngʻiroq qilay, kim koʻp qarz, qancha kechikkan? ".repeat(5), many); // warm
    const started = performance.now();
    withoutPeople("Bugun kimga qoʻngʻiroq qilay, kim koʻp qarz, qancha kechikkan? ".repeat(5), many);
    expect(performance.now() - started).toBeLessThan(500);
  });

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
  const given = "Today: 2026-12-29\nAll open debt: 5 700 000 UZS, 2 agreements\n№12, 1 200 000 UZS, 2026-12-20, 9 days late\n№14, 1 500 000 UZS, 2026-12-29, due today\n№12: whole debt left 4 200 000 UZS";
  it.each([
    ["№12 boʻyicha 1 200 000 soʻm, 9 kun kechikkan.", true],
    ["1.200.000 soʻm, muddati 20.12.2026.", true],
    ["Jami 1 300 000 soʻm.", false],
    ["№13 kechikkan.", false],
    ["Taxminan 1,2 mln soʻm.", false],
    ["Bu maʼlumot menda yoʻq.", true],
    ["№12 qarzi 4 200 000 UZS, hozir 1 200 000 UZS olish kerak, №14 esa 1 500 000 UZS.", true],
    ["№12 va №14 bugun 1 200 000 va 1 500 000 soʻm toʻlaydi.", true],
    ["1 200 000 сум должен №12.", true],
    ["№12 va №14 kechikkan, jami 5 700 000 soʻm.", true],
    ["Jami 2 ta shartnoma, 5 700 000 soʻm.", true],
    ["№12 qarzi 1 500 000 soʻm.", false],
    ["№12 qarzi 1 500 000 soʻm, №14 qarzi 1 200 000 soʻm.", false],
    ["№12 qarzi 5 700 000 soʻm.", false],
    ["Bir million ikki yuz ming soʻm.", false],
    ["Долг 1,2 миллиона.", false],
    ["Qarzi 500k soʻm.", false],
    ["Долг 500 тыс.", false],
    ["1'300'000 soʻm.", false],
    ["99-shartnoma kechikkan.", false],
    ["Договор 99 просрочен.", false],
    ["№12 kechikkan, bugungi jami qarz 5 700 000 soʻm.", true],
    ["№12 ga qoʻngʻiroq qiling. Jami qarz 5 700 000 soʻm.", true],
    ["Kechikkanlar №12 va №14. Ular 1 200 000 va 1 500 000 soʻm qarz.", true],
    ["По договору №12 просрочка 9 дней. У договора 15 дней нет.", true],
    ["№12 jami 1 500 000 soʻm qarz.", false],
    ["№12 qarzi.\nSumma: 1 500 000 soʻm.", false],
    ["77-raqamli shartnoma kechikkan.", false],
    ["Shartnoma raqami 77.", false],
    ["#77 kechikkan.", false],
    ["Qarz 1_300_000 soʻm.", false],
    ["Qarz 1-300-000 soʻm.", false],
    ["Qarz 1  300  000 soʻm.", false],
    ["Qarz １３０００００ soʻm.", false],
  ])("%s", (answer, believed) => expect(onlyKnownNumbers(answer, given)).toBe(believed));
});
