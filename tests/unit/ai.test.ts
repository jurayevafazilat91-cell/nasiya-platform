import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assistantContext, assistantFacts, languageOf, numbered, onlyKnownNumbers, periodLines, periodsFor, priceLines, withoutPeople } from "@/lib/assistant";

const env = vi.hoisted(() => ({}) as Record<string, string>);
vi.mock("@/lib/env", () => ({ env }));
// All three providers, whatever the site's own order is: these tests are about the router.
vi.mock("@/server/ai/config", async (original) => {
  const { TASKS, FLASH_LITE } = await original<typeof import("@/server/ai/config")>();
  const [first, ...rest] = TASKS.chat.chain;
  return { FLASH_LITE, TASKS: { ...TASKS, chat: { ...TASKS.chat, chain: [first, FLASH_LITE, ...rest] } } };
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

it("gives a picture to Workers AI and reads the answer of its newer models", async () => {
  const run = vi.fn(async () => ({ choices: [{ message: { content: "seen" } }] }));
  cloudflare.ai = { run };
  expect(await callAi("receipt", { system: "s", user: "u", image: "data:image/jpeg;base64,AA" }, () => true)).toMatchObject({ ok: true, text: "seen" });
  const [model, body] = run.mock.calls[0] as unknown as [string, { messages: object[] }];
  expect(model).toBe("@cf/google/gemma-4-26b-a4b-it");
  expect(body.messages[1]).toEqual({ role: "user", content: [{ type: "image_url", image_url: { url: "data:image/jpeg;base64,AA" } }, { type: "text", text: "u" }] });
});

it("asks Workers AI for an answer without thinking, also in words", async () => {
  answers[GROQ] = answers[GEMINI] = () => refused(500);
  const run = vi.fn(async () => ({ choices: [{ message: { content: "said" } }] }));
  cloudflare.ai = { run };
  expect(await ask()).toMatchObject({ ok: true, text: "said", model: "@cf/google/gemma-4-26b-a4b-it" });
  expect(run).toHaveBeenCalledWith("@cf/google/gemma-4-26b-a4b-it", expect.objectContaining({ chat_template_kwargs: { enable_thinking: false } }));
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

  it("puts the late ones and today's together, apart from those whose day comes later", () => {
    const counted = { salesTotal: 0n, salesCount: 0, collected: 0n, cash: 0n, receivable: 0n, overdue: 0n, overdueAgreements: 0, activeAgreements: 0 };
    const one = (number: number, dueDate: string, amount: bigint) => ({ id: `${number}`, number, disputed: false, customerId: `${number}`, customerName: "Demo", phone: "", payments: [{ seq: 1, dueDate, amount, paidOn: null }] });
    const told = (...list: ReturnType<typeof one>[]) => assistantContext(assistantFacts(list, "2026-12-29", "Demo"), counted).replaceAll("\u00a0", " ");
    const text = told(one(1, "2026-12-15", 1_500_000n), one(2, "2026-12-29", 1_000_000n), one(3, "2026-12-31", 700_000n));
    expect(text).toContain("due today together: 2 500 000 UZS, 2 agreements");
    expect(text).toMatch(/money from today: [^\n]+\n№1, [^\n]+\n№2, [^\n]+\nNot to be asked today[^\n]+\n№3, [^\n]+$/);
    expect(text).toContain("Due tomorrow (2026-12-30): nobody\n");
    expect(told(one(4, "2026-12-30", 700_000n), one(5, "2026-12-30", 300_000n))).toContain("Due tomorrow (2026-12-30): 1 000 000 UZS, 2 agreements: №4, №5\n");
    expect(told(one(3, "2026-12-31", 700_000n))).toMatch(/Nobody has to pay today\.\nNot to be asked today[^\n]+\n№3/);
    // More than fit: the late and today's come first, and it is said how many are left out.
    const many = told(...Array.from({ length: 70 }, (_, i) => one(i + 1, "2026-12-20", 1_000n)), one(99, "2026-12-31", 1n));
    expect(many).toContain("the first 60 of 70");
    expect(many.match(/^№/gm)).toHaveLength(60);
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

describe("the figures a question needs", () => {
  const today = "2026-12-29";
  const labels = (question: string, day = today) => periodsFor(question, day).slice(4).map((p) => `${p.label} ${p.from}..${p.to}`);
  it("always knows yesterday, this month and the last one", () => {
    expect(periodsFor("Salom", "2026-03-31")).toEqual([
      { label: "Yesterday", from: "2026-03-30", to: "2026-03-30" },
      { label: "This month so far", from: "2026-03-01", to: "2026-03-31" },
      { label: "Last month, the same days", from: "2026-02-01", to: "2026-02-28" },
      { label: "Last month, all of it", from: "2026-02-01", to: "2026-02-28" },
    ]);
  });
  it.each([
    ["Noyabrda qancha sotdik?", ["November 2026, the whole month 2026-11-01..2026-11-30"]],
    ["Сколько продали в ноябре?", ["November 2026, the whole month 2026-11-01..2026-11-30"]],
    ["25-dekabrda savdo qancha?", ["December 2026 so far 2026-12-01..2026-12-29", "That day 2026-12-25..2026-12-25"]],
    ["2025 noyabr savdosi", ["November 2025, the whole month 2025-11-01..2025-11-30"]],
    ["Bu hafta savdo qanday?", ["This week from Monday 2026-12-28..2026-12-29", "Last week 2026-12-21..2026-12-27", "The last 7 days 2026-12-23..2026-12-29"]],
    ["Birinchi chorakda savdo?", ["This quarter so far, Quarter 4 of 2026 2026-10-01..2026-12-29", "Quarter 3 of 2026 2026-07-01..2026-09-30", "Quarter 2 of 2026 2026-04-01..2026-06-30", "Quarter 1 of 2026 2026-01-01..2026-03-31"]],
    ["15.03.2026 kuni savdo qancha?", ["That day 2026-03-15..2026-03-15"]],
    ["2026-03-15 da savdo?", ["That day 2026-03-15..2026-03-15"]],
    ["Сколько продали позавчера?", ["That day 2026-12-27..2026-12-27"]],
    ["Oʻtgan kuni savdo qancha edi?", ["That day 2026-12-27..2026-12-27"]],
    ["Oxirgi 30 kun savdosi", ["The last 30 days 2026-11-30..2026-12-29"]],
    ["Прибыль за последние 3 месяца", ["The last 3 months 2026-09-30..2026-12-29"]],
    ["Noyabrning foydasi, в мае, mayda", ["May 2026, the whole month 2026-05-01..2026-05-31", "November 2026, the whole month 2026-11-01..2026-11-30"]],
    ["Mayli, aktiv mijozlar, акт, майка, gadjetlar, гадать, sentr", []],
    ["Kimga qoʻngʻiroq qilay?", []],
  ])("%s", (question, expected) => expect(labels(question)).toEqual(expected));
  it("takes last year's month at the start of a year, and all of them for a year", () => {
    expect(labels("dekabrda qancha sotdik?", "2027-01-05")).toEqual(["December 2026, the whole month 2026-12-01..2026-12-31"]);
    expect(labels("Bu yil qancha foyda qildik?")).toHaveLength(14);
    expect(labels("2025 yilda savdo", "2027-01-05")).toContain("The year 2025 2025-01-01..2025-12-31");
  });

  it("compares the months in code", () => {
    const zero = { count: 0, total: 0n, returned: 0n, margin: 0n, collected: 0n };
    const text = periodLines(periodsFor("", today), [zero, { count: 3, total: 9_000_000n, returned: 0n, margin: 1_000_000n, collected: 500_000n }, { count: 2, total: 6_000_000n, returned: 100_000n, margin: 1_500_000n, collected: 500_000n }, zero]).join("\n").replaceAll("\u00a0", " ");
    expect(text).toContain("Yesterday (2026-12-28): no sales and no payments");
    expect(text).toContain("sales 3 000 000 UZS more (50%), profit 500 000 UZS less (33%), money collected the same");
    expect(text).toContain("returned goods 100 000 UZS");
  });

  const goods = [
    { name: "iPhone 15 128GB", price: 12_000_000n },
    { name: "iPhone 14 128GB", price: 9_000_000n },
    { name: "Samsung Galaxy A54", price: 4_500_000n },
    { name: "Xiaomi Redmi 13", price: 2_100_000n },
    { name: "Pul sanash mashinasi Pro", price: 1_900_000n },
  ];
  it.each([
    ["iPhone 15 qancha turadi?", "iPhone 15 128GB"],
    ["Сколько стоит айфон 14?", "iPhone 14 128GB"],
    ["Samsungning narxi qancha", "Samsung Galaxy A54"],
    ["Почём редми 13?", "Xiaomi Redmi 13"],
    ["a54 narxi qancha", "Samsung Galaxy A54"],
  ])("%s", (question, first) => expect(priceLines(question, goods)[1]).toMatch(new RegExp(`^Price of ${first}: `)));
  it("says when there is no such product, and nothing when it was not asked", () => {
    expect(priceLines("Televizor narxi qancha?", goods)).toEqual(["Prices: no product in the catalogue has the words of the question"]);
    expect(priceLines("15 kun kechikkanlar kim?", goods)).toEqual([]);
    expect(priceLines("Bugun qancha pul tushdi? Promo bormi?", goods)).toEqual([]);
    expect(priceLines("Kabel narxi?", [{ name: "Kabel 90 123 45 67", price: 1n }])[1]).toMatch(/^Price of Kabel \(…\): /);
  });

  it.each([
    ["iPhone 15 128GB narxi 12 000 000 soʻm.", true],
    ["Artel 4K televizor narxi 3 000 000 soʻm.", true],
    ["№12 oxirgi marta 2026-12-01 kuni 500 000 soʻm toʻlagan.", true],
    ["№12 oxirgi marta 01.12.2026 kuni 500 000 soʻm toʻlagan.", true],
    ["№12 oxirgi marta 11.12.2026 kuni 500 000 soʻm toʻlagan.", false],
    ["2026-12-25 haqida maʼlumot yoʻq.", true],
    ["Artel 4K narxi 12 000 000 soʻm.", false],
    ["iPhone 15 128GB 12 000 000 soʻm, Artel 4K 3 000 000 soʻm turadi.", true],
    ["№12 qarzi 500 000 soʻm.", false],
    ["№12 500 000 soʻm toʻlashi kerak.", false],
    ["№12 qoldigʻi 6 500 000 soʻm.", false],
    ["№12 jami 1 500 000 UZS toʻlagan, 5 000 000 UZS qoldi.", true],
    ["№12 заплатил 1 500 000 UZS, осталось 5 000 000 UZS.", true],
    ["Последний платёж по №12: 500 000 UZS, 01.12.2026.", true],
    ["Позвоните по №12 к вечеру.", true],
    ["№12 shartnoma summasi 6 500 000 UZS.", true],
    ["Последний платёж по №12 был 01.12.2026. Сумма составила 500 000 UZS.", true],
    ["№12 boʻyicha toʻliq qarz 6 500 000 UZS.", false],
    ["Сумма долга по №12: 6 500 000 UZS.", false],
  ])("%s", (answer, believed) =>
    expect(
      onlyKnownNumbers(answer, "Today: 2026-12-29\nPrice of iPhone 15 128GB: 12 000 000 UZS\nPrice of Artel 4K: 3 000 000 UZS\n№12: whole debt left 5 000 000 UZS\n№12: paid so far 1 500 000 UZS of 6 500 000 UZS\n№12: paid 500 000 UZS on 2026-12-01, cash"),
    ).toBe(believed),
  );
});

describe("an agreement as it is written or said", () => {
  it.each([
    ["12-shartnoma boʻyicha qancha qarz qoldi?", "№12 shartnoma boʻyicha qancha qarz qoldi?"],
    ["12 shartnomaning qarzi", "№12 shartnomaning qarzi"],
    ["12 - shartnoma", "№12 shartnoma"],
    ["12-chi shartnoma, 7nchi shartnoma", "№12 shartnoma, №7 shartnoma"],
    ["12-sonli shartnoma", "№12 shartnoma"],
    ["shartnoma 12 boʻyicha qarz", "shartnoma №12 boʻyicha qarz"],
    ["Oʻn ikkinchi shartnoma boʻyicha", "№12 shartnoma boʻyicha"],
    ["o'n to'rtinchi shartnoma", "№14 shartnoma"],
    ["bir yuz yigirma uchinchi shartnoma", "№123 shartnoma"],
    ["ikki ming oʻttiz toʻqqizinchi shartnoma", "№2039 shartnoma"],
    ["Сколько осталось по 12-му договору?", "Сколько осталось по №12 договору?"],
    ["Сколько осталось по 12 договору?", "Сколько осталось по №12 договору?"],
    ["Сколько осталось по договору 12?", "Сколько осталось по договору №12?"],
    ["долг 12-го договора", "долг №12 договора"],
    ["договор номер 12", "договор номер №12"],
  ])("%s", (said, asked) => expect(numbered(said)).toBe(asked));

  it.each([
    "№12 shartnoma qarzi qancha?",
    "12 ta shartnoma bormi?",
    "Ikkinchi shartnoma qachon tuzilgan?",
    "Просрочены 2 договора или 12 договоров?",
    "договор 12 месяцев",
    "shartnoma 12 oyga, shartnoma 500 ming",
    "15.03.2026 shartnoma, 5 000 000 shartnoma",
    "Bu oy qancha savdo qildik, oʻtgan oydan koʻpmi?",
  ])("leaves: %s", (question) => expect(numbered(question)).toBe(question));
});

describe("the language of an answer", () => {
  it.each([
    "Сколько денег собрали на этот месяц",
    "Сколько денег собрали за этот месяц?",
    "С кого сегодня взять деньги?",
    "Сколько осталось по договору №12?",
    "Кому звонить сегодня?",
    "Почём айфон 15?",
    "Прибыль за квартал",
    "Кто больше всех должен?",
    "Какие были платежи по №4?",
    "Сколько савдо сегодня?",
    "Есть долг у (mijoz)?",
    "Сколько стоит Samsung Galaxy A55",
    "Самые большие долги",
    "Что продали вчера",
    "Его долг?",
    "Кому звонить?",
    "Кто купил камеру?",
  ])("Russian: %s", (question) => {
    expect(languageOf(question, "uz")).toBe("ru");
    expect(languageOf(question, "ru")).toBe("ru");
  });

  it.each([
    "Bugun kimlardan pul olish kerak?",
    "bu oy qancha savdo qildik o'tgan oydan ko'pmi",
    "Oʻn ikkinchi shartnoma boʻyicha qancha qarz qoldi?",
    "№12 qarzi",
    "iPhone 15 narxi",
    "Kecha nechta sotdik?",
    "eng koʻp sotilgan tovar",
    "Kim kechikkan?",
    "Бугун канча савдо килдик",
    "Кимлардан пул олиш керак",
    "Самсунг а55 нархи қанча",
    "канча карз колди",
    "(mijoz) qachon toʻlagan?",
  ])("Uzbek: %s", (question) => {
    expect(languageOf(question, "uz")).toBe("uz");
    expect(languageOf(question, "ru")).toBe("uz");
  });

  it.each(["№12?", "iPhone 15 Pro Max?", "A55", "(mijoz)?", "?"])("the site's own: %s", (question) => {
    expect(languageOf(question, "uz")).toBe("uz");
    expect(languageOf(question, "ru")).toBe("ru");
  });
});
