import { calendarRows, DUE_AHEAD, DUE_BACK, type DueState } from "@/lib/dashboard";
import { addDays, addMonthsClamped, daysBetween, isIsoDate, quarterStart } from "@/lib/dates";
import { formatUzs, sum } from "@/lib/money";
import { reminderText } from "@/lib/reminder";

type Agreement = {
  id: string;
  number: number;
  disputed: boolean;
  customerId: string;
  customerName: string;
  phone: string;
  payments: { seq: number; dueDate: string; amount: bigint; paidOn: string | null }[];
};

const FIRST = 3;
const BIGGEST = 5;

// Whom to ask first: today's customers, with one place kept for the longest overdue.
export const firstToAsk = <T>(due: T[], overdue: T[]) => [...due.slice(0, overdue.length ? FIRST - 1 : FIRST), ...overdue].slice(0, FIRST);

// What the assistant knows: the open rows of "who has to pay" on the start page, so both always show the same
// sums, each with the reminder the seller can send.
export function assistantFacts(agreements: Agreement[], today: string, store: string, card = "") {
  const rows = calendarRows(agreements, addDays(today, -DUE_BACK), today)
    .filter((r) => r.main.state !== "paid")
    .map(({ id, number, disputed, customerId, customerName, phone, main }) => ({
      ...main,
      id,
      number,
      disputed,
      customerId,
      customerName,
      phone,
      text: reminderText(daysBetween(main.dueDate, today), { amount: String(main.amount), dueDate: main.dueDate, number: String(number), store }, card),
    }));
  const of = (state: DueState) => {
    const mine = rows.filter((r) => r.state === state);
    return { rows: mine, total: sum(mine.map((r) => r.amount)), customers: new Set(mine.map((r) => r.customerId)).size };
  };
  const [overdue, due, upcoming] = [of("overdue"), of("due"), of("upcoming")];
  return {
    today,
    overdue,
    due,
    upcoming,
    first: firstToAsk(due.rows, overdue.rows),
    biggest: [...rows].sort((a, b) => (a.amount < b.amount ? 1 : a.amount > b.amount ? -1 : 0)).slice(0, BIGGEST),
  };
}
export type Facts = ReturnType<typeof assistantFacts>;
export type FactRow = Facts["first"][number];

// What a model is told and what of its answer is believed (DECISIONS D-045). It gets agreement numbers, sums and
// dates; names and phones stay here, and the page puts the names back.

type Figures = { salesTotal: bigint; salesCount: number; collected: bigint; cash: bigint; receivable: bigint; overdue: bigint; overdueAgreements: number; activeAgreements: number };
const MAX_ROWS = 60; // about 2 000 tokens, a quarter of what the smallest free tier takes in a minute

export function assistantContext(facts: Facts, f: Figures) {
  const all = [...facts.overdue.rows, ...facts.due.rows, ...facts.upcoming.rows];
  const uzs = (n: bigint) => `${formatUzs(n)} UZS`;
  const line = (r: FactRow) => {
    const late = daysBetween(r.dueDate, facts.today);
    return `№${r.number}, ${uzs(r.amount)}, ${r.dueDate}, ${late > 0 ? `${late} days late` : late === 0 ? "due today" : `in ${-late} days`}${r.disputed ? ", disputed" : ""}`;
  };
  // Counted here: asked whom to take money from today, a model named those due today and forgot the late ones.
  const now = facts.overdue.rows.length + facts.due.rows.length;
  const rows = all.slice(0, MAX_ROWS).map(line);
  const tomorrow = addDays(facts.today, 1);
  const next = facts.upcoming.rows.filter((r) => r.dueDate === tomorrow);
  return [
    `Today: ${facts.today}`,
    `Sales today: ${uzs(f.salesTotal)}, ${f.salesCount} sales`,
    `Instalment money collected today: ${uzs(f.collected)}`,
    `Cash today: ${uzs(f.cash)}`,
    `All open debt: ${uzs(f.receivable)}, ${f.activeAgreements} agreements`,
    `Overdue debt: ${uzs(f.overdue)}, ${f.overdueAgreements} agreements`,
    `To take today, from the late ones and from those due today together: ${uzs(facts.overdue.total + facts.due.total)}, ${now} agreements`,
    `Of it due only today: ${uzs(facts.due.total)}, ${facts.due.customers} customers`,
    `Due in the next ${DUE_AHEAD} days, not today: ${uzs(facts.upcoming.total)}, ${facts.upcoming.customers} customers`,
    `Due tomorrow (${tomorrow}): ${next.length ? `${uzs(sum(next.map((r) => r.amount)))}, ${next.length} agreements: ${next.slice(0, MAX_ROWS).map((r) => `№${r.number}`).join(", ")}` : "nobody"}`,
    `Who pays after ${addDays(facts.today, DUE_AHEAD)} is not known here.`,
    ...(now ? [`Agreements to take money from today: every late one and every one due today${now > MAX_ROWS ? `, the first ${MAX_ROWS} of ${now}` : ""} (number, sum to take now, due date, state):`, ...rows.slice(0, now)] : ["Nobody has to pay today."]),
    ...(rows.length > now ? [`Not to be asked today, the day comes later${all.length > MAX_ROWS ? `, the first ${MAX_ROWS - now} of ${facts.upcoming.rows.length}` : ""}:`, ...rows.slice(now)] : []),
  ].join("\n");
}

// One spelling for a name: Latin or Cyrillic, any apostrophe, and the letters people mix up (Qodirova, Кадырова,
// Kadirova; Muhammad, Mukhammad).
const LATIN: Record<string, string> = Object.fromEntries(
  "а a б b в v г g д d е e ё yo ж j з z и i й y к k л l м m н n о o п p р r с s т t у u ф f х x ц ts ч ch ш sh щ sh ы i э e ю yu я ya ў o қ q ғ g ҳ x".split(" ").flatMap((c, i, a) => (i % 2 ? [] : [[c, a[i + 1]]])),
);
const spell = (word: string) =>
  [...word.toLowerCase()].map((c) => LATIN[c] ?? c).join("")
    .replace(/[^a-z]/g, "").replace(/(?<![sc])h/g, "x").replace(/kx/g, "x").replace(/ye/g, "e").replace(/q/g, "k").replace(/w/g, "v").replace(/[ou]/g, "a").replace(/(.)\1+/g, "$1");
// Endings of Uzbek and Russian, in that spelling.
const ENDING = /^(ning|niki|dagi|gacha|dan|lar|jan|xan|chi|cha|ing|ni|ga|ka|da|mi|im|am|ay|a|e|i|y)+$/;
// Words of a question that are also short names: a name only beside another name ("Kim Sergey").
const COMMON = new Set("kim ay an ba sha sa na ne da za pa ta li nam ana men sen bir kan pal bar sana jami".split(" "));
const WORD = /[\p{L}\p{M}ʻʼ'’‘`´′]+/gu;
// Letters and digits as they are read: without invisible signs, full-width ones as usual ones.
const plain = (text: string) => text.replace(/\p{Cf}/gu, "").replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const GAP = "[\\s()./_·\\-\\u2010-\\u2015\\u2212]*";
// Phones, bank cards, passports, personal numbers (PINFL), addresses of mail and Telegram.
const PRIVATE = new RegExp(
  [
    "[^\\s@]+@[^\\s@]+\\.[^\\s@]+|@\\w{4,}|t\\.me/\\S+",
    `\\+${GAP}(?:\\d${GAP}){9,14}\\d`,
    "(?<!\\d)\\d{2}, ?\\d{3}, ?\\d{2}, ?\\d{2}(?!\\d)",
    "(?<![\\d.№])(?:998[\\s-]?)?\\d{2}[\\s-](?:\\d{4}|\\d{2}[\\s-]\\d{2})[\\s-]\\d{3}(?!\\d)",
    `(?<!\\d)\\d{4}${GAP}\\d{4}${GAP}\\d{4}${GAP}\\d{4}(?!\\d)`,
    "(?<!\\d)\\d{14}(?!\\d)",
    `(?<!\\d)(?:(?:\\+?998|8)${GAP})?\\(?\\d{2}${GAP}\\d{3}${GAP}\\d{2}${GAP}\\d{2}(?!\\d)`,
    "(?<!\\d)\\d{3}-\\d{2}-\\d{2}(?!\\d)",
    "(?<!\\p{L})(?:\\p{Lu}{2}\\s?|\\p{L}{2})\\d{7}(?!\\d)",
  ].join("|"),
  "gu",
);

// The question without people: a customer's name becomes the numbers of their agreements, a phone is cut out.
// shortcut: a name with a typing mistake, or of somebody who is not a customer, is not recognised. So only
// providers that do not train on questions get them (server/ai/config.ts), and the window says it.
export function withoutPeople(question: string, people: { name: string; numbers: number[] }[]) {
  const known = new Map<string, Set<number>>();
  const add = (key: string, numbers: number[]) => {
    const all = known.get(key) ?? new Set<number>();
    known.set(key, all);
    for (const n of numbers) all.add(n);
  };
  for (const { name, numbers } of people)
    for (const word of name.match(WORD) ?? []) {
      const key = spell(word);
      if (key.length < 2) continue;
      add(key, numbers);
      const short = key.replace(/(jan|xan|bek|ay)$/, ""); // Alijon is also called Ali
      if (short !== key && short.length > 2) add(short, numbers);
    }
  // A long name is known by its stem whatever follows; a short one only with an ending, or "Ali" would hide "olib".
  const stems = [...known.keys()].filter((k) => k.length > 2).map((key) => ({ key, stem: key.length > 4 ? key.replace(/[aeiy]$/, "") : key })).sort((a, b) => b.stem.length - a.stem.length);
  const byStart = Map.groupBy(stems, ({ stem }) => stem.slice(0, 3)); // a store may have thousands of customers
  const find = (word: string) => {
    const w = spell(word);
    const key = known.has(w) ? w : byStart.get(w.slice(0, 3))?.find(({ stem }) => w.startsWith(stem) && (stem.length > 4 || ENDING.test(w.slice(stem.length))))?.key;
    return key === undefined ? undefined : { numbers: known.get(key)!, common: COMMON.has(key) };
  };
  const text = plain(question).replace(PRIVATE, "(…)");
  const words = [...text.matchAll(WORD)].map((m) => ({ at: m.index, end: m.index + m[0].length, text: m[0], ...find(m[0]) }));
  const beside = (i: number, j: number) => {
    const [a, b] = [words[Math.min(i, j)], words[Math.max(i, j)]];
    return a && b && words[j].numbers && !words[j].common && /^\s*$/.test(text.slice(a.end, b.at));
  };
  const names = words.map((w, i) => (w.numbers && (!w.common || beside(i, i - 1) || beside(i, i + 1)) ? w.numbers : undefined));
  // "Karimov Ali" is one person: the numbers both words share.
  let open: { at: number; numbers: Set<number> } | undefined;
  const parts: (string | Set<number>)[] = [];
  let end = 0;
  words.forEach((w, i) => {
    const between = text.slice(end, w.at);
    const numbers = names[i];
    if (numbers && open && /^\s*$/.test(between)) {
      const both = new Set([...open.numbers].filter((n) => numbers.has(n)));
      open.numbers = both.size ? both : new Set([...open.numbers, ...numbers]);
      parts[open.at] = open.numbers;
    } else {
      parts.push(between);
      open = numbers && { at: parts.length, numbers };
      parts.push(numbers ?? w.text);
    }
    end = w.end;
  });
  parts.push(text.slice(end));
  return parts.map((p) => (typeof p === "string" ? p : p.size ? [...p].sort((a, b) => a - b).map((n) => `№${n}`).join(", ") : "(mijoz)")).join("");
}

// The language to answer in: the question's, not the site's. Told by code, a small model gets it wrong.
// shortcut: Uzbek is known by the words sellers ask with. Latin letters without one of them ("iPhone 15?") and a bare
// number say nothing, so the site's language stays.
const UZBEK = "bugun kecha ertaga qancha necha qachon qaysi qanday qayer kimlar kimdan kimga kimning kimda qarz savdo sotil sotdi sotuv narx foyda mijoz shartnoma tolov tola kerak qoldi qolgan boyicha turadi oylik haftada hafta kechik olish yigil berdi keldi tushdi tushgan bormi uchun bilan otgan nima yilda oyda nechta nechi muddat tushum naqd jami menga hisob korsat".split(" ").map(spell);
const UZBEK_SHORT = new Set("eng kim bu pul oy yil kun kop kopmi".split(" ").map(spell));
export function languageOf(question: string, site: "uz" | "ru"): "uz" | "ru" {
  if (/[ўқғҳ]/iu.test(question)) return "uz";
  const words = plain(question).replaceAll("(mijoz)", "").match(WORD) ?? [];
  const uzbek = (word: string) => UZBEK.some((stem) => spell(word).startsWith(stem)) || UZBEK_SHORT.has(spell(word));
  const [told, russian] = [words.filter(uzbek).length, words.filter((w) => /\p{Script=Cyrillic}/u.test(w) && !uzbek(w)).length];
  if (!russian) return told ? "uz" : site;
  return told >= russian ? "uz" : "ru"; // "Сколько савдо сегодня?" is Russian, "Бугун канча савдо килдик" is not
}

// What a question is about decides what a model is told: the free allowance is small (server/ai/config.ts), and it
// should not get more of the store than the question needs.
export type Period = { label: string; from: string; to: string };
// As spell() writes them, with the endings of a month only: "mayli" is not May.
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may?", "iyan", "iyal", "avgast", "senty?abr", "akty?abr", "nayabr", "dekabr"].map((m) => new RegExp(`^${m}(?:ning|dagi|gacha|dan|ni|ga|da|y?a|e|i|y|y?[ae]m)?$`));
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function periodsFor(question: string, today: string): Period[] {
  const words = [...plain(question).matchAll(WORD)].map((m) => ({ key: spell(m[0]), before: /(?<!\d)(\d{1,2})[\s-]*$/.exec(plain(question).slice(0, m.index))?.[1] }));
  const says = (...starts: string[]) => words.some(({ key }) => starts.some((s) => key.startsWith(s)));
  const monthStart = `${today.slice(0, 8)}01`;
  const lastStart = addMonthsClamped(monthStart, -1);
  const whole = (start: string): Period => {
    const end = addDays(addMonthsClamped(start, 1), -1);
    return { label: `${MONTH_NAMES[Number(start.slice(5, 7)) - 1]} ${start.slice(0, 4)}${end > today ? " so far" : ", the whole month"}`, from: start, to: end > today ? today : end };
  };
  const list: Period[] = [
    { label: "Yesterday", from: addDays(today, -1), to: addDays(today, -1) },
    { label: "This month so far", from: monthStart, to: today },
    { label: "Last month, the same days", from: lastStart, to: addMonthsClamped(today, -1) },
    { label: "Last month, all of it", from: lastStart, to: addDays(monthStart, -1) },
  ];
  if (says("xafta", "nedel")) {
    const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
    list.push({ label: "This week from Monday", from: monday, to: today }, { label: "Last week", from: addDays(monday, -7), to: addDays(monday, -1) }, { label: "The last 7 days", from: addDays(today, -6), to: today });
  }
  if (says("charak", "kvartal"))
    for (let i = 0; i < 4; i++) {
      const start = addMonthsClamped(quarterStart(today), -3 * i);
      const quarter = `Quarter ${Math.ceil(Number(start.slice(5, 7)) / 3)} of ${start.slice(0, 4)}`;
      list.push(i ? { label: quarter, from: start, to: addDays(addMonthsClamped(start, 3), -1) } : { label: `This quarter so far, ${quarter}`, from: start, to: today });
    }
  const days = new Set(datesOf(plain(question)).filter((d) => isIsoDate(d) && d <= today));
  if (/pazavchera|allakecha/.test(words.map((w) => w.key).join(" ")) || /(?:o.?tgan|avvalgi|oldingi) kuni/iu.test(question)) days.add(addDays(today, -2));
  for (const day of days) list.push({ label: "That day", from: day, to: day });
  // "Oxirgi 30 kun", "последние 3 месяца"
  const last = /(?:oxirgi|so.?nggi|послед\p{L}*)\s+(\d{1,3})\s*(?:ta\s+)?(kun|ҳ?afta|hafta|oy|дн|ден|недел|мес)/iu.exec(plain(question));
  if (last) {
    const [n, unit] = [Number(last[1]), last[2].toLowerCase()];
    const from = /^(?:oy|мес)/.test(unit) ? addDays(addMonthsClamped(today, -Math.min(n, 36)), 1) : addDays(today, 1 - n * (/afta|недел/.test(unit) ? 7 : 1));
    list.push({ label: `The last ${n} ${/^(?:oy|мес)/.test(unit) ? "months" : /afta|недел/.test(unit) ? "weeks" : "days"}`, from, to: today });
  }
  const year = Number(today.slice(0, 4));
  const allMonths = says("yil", "aylar", "mesyatsam") || words.some(({ key }) => /^gad(?:a|e|y|am)?$/.test(key));
  const said = /(?<![\d.-])20\d\d(?![\d.-]*\d)/.exec(question)?.[0];
  if (allMonths) list.push({ label: "This year so far", from: `${year}-01-01`, to: today }, { label: "Last year", from: `${year - 1}-01-01`, to: `${year - 1}-12-31` });
  if (said && Number(said) < year - 1) list.push({ label: `The year ${said}`, from: `${said}-01-01`, to: `${said}-12-31` });
  MONTHS.forEach((name, m) => {
    const named = words.filter(({ key }) => name.test(key));
    if (!allMonths && !named.length) return;
    // The last one that has begun: in December "November" is this year's, in January last year's.
    const start = (said ? [said] : [year, year - 1]).map((y) => `${y}-${String(m + 1).padStart(2, "0")}-01`).find((d) => d <= today);
    if (!start) return;
    list.push(whole(start));
    for (const { before } of named) {
      const day = `${start.slice(0, 8)}${before?.padStart(2, "0")}`;
      if (before && isIsoDate(day) && day <= today) list.push({ label: "That day", from: day, to: day });
    }
  });
  return list;
}

export function periodLines(periods: Period[], totals: { count: number; total: bigint; returned: bigint; margin: bigint; collected: bigint }[]) {
  const uzs = (n: bigint) => `${formatUzs(n)} UZS`;
  const lines = periods.map(({ label, from, to }, i) => {
    const t = totals[i];
    const days = from === to ? from : `${from} to ${to}`;
    if (!t.count && !t.returned && !t.collected) return `${label} (${days}): no sales and no payments`;
    return `${label} (${days}): sales ${uzs(t.total)}, ${t.count} sales${t.returned ? `, returned goods ${uzs(t.returned)}` : ""}, profit ${uzs(t.margin)}, instalment money collected ${uzs(t.collected)}`;
  });
  const at = (label: string) => totals[periods.findIndex((p) => p.label === label)];
  const [now, before] = [at("This month so far"), at("Last month, the same days")];
  // Counted here: a model may not subtract.
  const compared = (what: string, a: bigint, b: bigint) => {
    if (a === b) return `${what} the same`;
    const by = a > b ? a - b : b - a;
    return `${what} ${uzs(by)} ${a > b ? "more" : "less"}${b > 0n ? ` (${(by * 100n) / b}%)` : ""}`;
  };
  return [
    "Periods (profit is price minus cost of the goods sold, without the instalment markup):",
    ...lines,
    `This month compared with the same days of last month: ${compared("sales", now.total, before.total)}, ${compared("profit", now.margin, before.margin)}, ${compared("money collected", now.collected, before.collected)}`,
  ];
}

// What a customer of the store's bot may ask about: their own open agreements. Everything is counted here (D-056).
type Owed = { number: number; total: bigint; paid: bigint; items: { dueDate: string; amount: bigint; paid: bigint }[] };
const MAX_PAYMENTS = 12;

export function customerLines(agreements: Owed[], today: string) {
  const monthEnd = addDays(addMonthsClamped(`${today.slice(0, 8)}01`, 1), -1);
  const uzs = (n: bigint) => `${formatUzs(n)} UZS`;
  const all = agreements.map(({ number, total, paid, items }) => {
    const open = items.filter((i) => i.paid < i.amount).map((i) => ({ dueDate: i.dueDate, left: i.amount - i.paid }));
    return { number, total, paid, open, late: open.filter((i) => i.dueDate < today), next: open.find((i) => i.dueDate >= today) };
  });
  const lateOf = (a: (typeof all)[number]) => sum(a.late.map((i) => i.left));
  return [
    `Today: ${today}`,
    ...(all.length ? [] : ["This customer owes nothing."]),
    ...(all.length > 1 ? [`All agreements together: whole debt left ${uzs(sum(all.map((a) => a.total - a.paid)))}, late now ${uzs(sum(all.map(lateOf)))}`] : []),
    ...all.flatMap((a) => [
      `№${a.number}: whole debt left ${uzs(a.total - a.paid)} of ${uzs(a.total)}`,
      `№${a.number}: ${a.late.length ? `late now ${uzs(lateOf(a))}, the oldest since ${a.late[0].dueDate}, ${daysBetween(a.late[0].dueDate, today)} days` : "nothing is late"}`,
      ...(a.next ? [`№${a.number}: next payment ${uzs(a.next.left)} on ${a.next.dueDate}, ${a.next.dueDate === today ? "today" : `in ${daysBetween(today, a.next.dueDate)} days`}`] : []),
      `№${a.number}: to pay until the end of this month (${monthEnd}), what is late included, ${uzs(sum(a.open.filter((i) => i.dueDate <= monthEnd).map((i) => i.left)))}`,
      `№${a.number}: ${a.open.length} payments left to make${a.open.length > MAX_PAYMENTS ? `, the first ${MAX_PAYMENTS}` : ""}: ${a.open.slice(0, MAX_PAYMENTS).map((i) => `${uzs(i.left)} on ${i.dueDate}`).join("; ")}`,
    ]),
  ];
}

// The store alone gives time, discounts and pardons: an answer that speaks of them is not shown to a customer.
const PROMISE = /chegirma|kechir(?:il|di|am)|kechiktir(?:ish|sa)|ruxsat|скидк|прост(?:ил|им|ят)|разреш|отсроч/iu;
export const promises = (answer: string) => PROMISE.test(answer);

const ALIAS: Record<string, string> = { ayfon: "iphone", ayfun: "iphone", syaomi: "xiaomi", shaomi: "xiaomi", shiaomi: "xiaomi" };
const goodsWords = (text: string) =>
  (plain(text).toLowerCase().match(/[\p{L}\d]+/gu) ?? [])
    .map((w) => [...w].map((c) => LATIN[c] ?? c).join("").replace(/[^a-z\d]/g, ""))
    .map((w) => { const said = Object.keys(ALIAS).find((a) => w.startsWith(a)); return said ? ALIAS[said] + w.slice(said.length) : w; });
const PRICE_WORD = /narx|turadi|necha ?pul|цен|стоит|поч[её]м/iu;
// Words of the question itself, though a product may have them too ("Pul sanash mashinasi").
const NOT_GOODS = /^(?:narx|pul|nech|qanch|bugun|bor$|kim|kun|skolk|tsen|stoi|pochem)/;
const isName = (t: string) => /^[a-z]{3}/.test(t) || /[a-z]\d|\d[a-z]/.test(t); // "samsung", "a55"
const hits = (asked: string[], name: string) =>
  [...new Set(goodsWords(name))].filter((t) => asked.some((w) => w === t || (/^[a-z]{3}/.test(t) && w.startsWith(t) && ENDING.test(spell(w.slice(t.length))))));

// The products a question names, the best match first: "samsungning" is Samsung, "айфон" is iPhone.
export function priceLines(question: string, goods: { name: string; price: bigint }[], limit = 10) {
  const asked = goodsWords(question).filter((w) => !NOT_GOODS.test(w));
  const found = goods
    .map((g) => {
      const hit = hits(asked, g.name);
      return { ...g, score: hit.some(isName) ? hit.length : 0 };
    })
    .filter((g) => g.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!found.length) return PRICE_WORD.test(question) ? ["Prices: no product in the catalogue has the words of the question"] : [];
  return [`Cash prices${found.length > limit ? `, the first ${limit} of ${found.length} products` : ""}:`, ...found.slice(0, limit).map((g) => `Price of ${g.name.replace(/\s+/g, " ").replace(PRIVATE, "(…)")}: ${formatUzs(g.price)} UZS`)];
}

const NUMBERS = /\d{1,3}(?:(?:\s{1,2}|[.,'ʻʼ‘’`_-])\d{3})+(?!\d)|\d+/g;
const numbersOf = (text: string) => (text.match(NUMBERS) ?? []).map((n) => n.replace(/\D/g, ""));
const AGREEMENT = /(?:№|#|\bno\.)\s?(\d+)|(?<!\d)(\d+)-(?:(?:son|raqam)\p{L}*\s+)?(?:shartnoma|шартнома|договор)|(?:shartnoma|raqami|договор(?:а|у|е|ом)?)\s+(\d+)(?!\d|\s*(?:год|г\.|дн|день|дня|kun|yil|ta))/giu;
const agreementsIn = (text: string) => [...text.matchAll(AGREEMENT)].map((m) => ({ at: m.index, number: m[1] ?? m[2] ?? m[3] }));

// An agreement as a seller writes or says it becomes №12: "12-shartnoma", "oʻn ikkinchi shartnoma", "по 12-му договору".
// Not a count: "12 ta shartnoma", "2 договора". A lone word stays: "ikkinchi shartnoma" may be somebody's second one.
const COUNTS = { bir: 1, ikki: 2, uch: 3, tort: 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, toqqiz: 9, on: 10, yigirma: 20, ottiz: 30, qirq: 40, ellik: 50, oltmish: 60, yetmish: 70, sakson: 80, toqson: 90, yuz: 100, ming: 1000 };
const MARK = "[ʻʼ‘’'`]?";
const COUNT = Object.keys(COUNTS).map((w) => w.replace(/^(t?o)(?=[ntr])/, `$1${MARK}`).replace(/^toq/, `to${MARK}q`)).join("|");
const NAMED = "(?:shartnoma|шартнома)";
const SAID = new RegExp(`(?<![\\p{L}\\d])((?:(?:${COUNT})\\s+)+(?:${COUNT}))i?nchi\\s+(?=(?:(?:son|raqam)\\p{L}*\\s+)?${NAMED})`, "giu");
const BEFORE = new RegExp(`(?<![\\p{L}\\d№#]|\\d[\\s.,-])(\\d{1,5})(?:[\\s-]*(?:i?nchi|chi|son\\p{L}*|raqam\\p{L}*))?[\\s-]+(?=${NAMED})|(?<![\\p{L}\\d№#]|\\d[\\s.,-])(\\d{1,5})(?:\\s*-?\\s*(?:й|го|му|м|ый|ого|ому|ом)\\s+(?=договор)|[\\s-]+(?=договор(?:у|ом|е)?(?!\\p{L})))`, "giu");
const AFTER = /((?:shartnoma|шартнома|договор(?:а|у|е|ом)?)\s+(?:raqami\s+|номер\s+)?)(\d{1,5})(?![\d-]|[\s.,]\d|\s*(?:год|г\.|дн|ден|мес|kun|oy|yil|ta(?!\p{L})|so|сум|тыс|мин|млн|mln|ming|mill?ion))/giu;
export function numbered(question: string) {
  const worth = (words: string) => {
    let [all, part] = [0, 0];
    for (const word of words.toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/)) {
      const n = COUNTS[word as keyof typeof COUNTS];
      if (n === 1000) [all, part] = [all + (part || 1) * n, 0];
      else part = n === 100 ? (part || 1) * n : part + n;
    }
    return all + part;
  };
  return question
    .replace(SAID, (_, words: string) => `№${worth(words)} `)
    .replace(BEFORE, (_, a?: string, b?: string) => `№${a ?? b} `)
    .replace(AFTER, "$1№$2");
}
// Sums in words or cut short cannot be compared: "1,2 mln", "bir million", "500k".
const IN_WORDS = /(?<!\p{L})(?:mln|million|mlrd|milliard|ming|млн|миллион|млрд|миллиард|тыс|минг)/iu;
const CUT_SHORT = /(?<!№\s?|\d)\d+\s?[kmкм](?!\p{L})/giu; // but "№2 к вечеру"
// Said of money that came in, not of money that is owed ("toʻlashi kerak").
const PAID = /to.?la(?:n?gan|n?di|b\b|yapti)|to.?lov|плат[её]ж|(?:о|за|у|вы)?плати(?:л|в)|плачен|вн[её]с|погас|погаш/iu;
const SUM_OF = /summa|qiymat|сумм/iu; // "the agreement's sum is", "the sum was", but not of a debt
const DEBT = /qarz|qol(?:di|gan)|долг|остат|остал|задолж/iu;
const DATE = /(?<!\d)(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\.(\d{1,2})\.(\d{4}))(?!\d)/g;
const datesOf = (text: string) => [...text.matchAll(DATE)].map((m) => (m[1] ? m[0] : `${m[6]}-${m[5].padStart(2, "0")}-${m[4].padStart(2, "0")}`));

// Money is counted by code, never by a model. An answer is thrown away when it has a sum or an agreement that is not
// in the figures, or gives an agreement the sum of another. Small numbers (days, how many) are not checked.
export function onlyKnownNumbers(answer: string, figures: string) {
  answer = plain(answer);
  const known = new Set(numbersOf(figures));
  const dates = new Set(datesOf(figures));
  // "4K" may be the name of a product, but "500k" that is not in the figures is a sum.
  if (!(answer.match(CUT_SHORT) ?? []).every((s) => figures.toLowerCase().includes(s.toLowerCase()))) return false;
  const shared = new Set(figures.split("\n").filter((line) => !line.startsWith("№")).flatMap(numbersOf));
  const own = new Map<string, Set<string>>();
  const paid = new Map<string, Set<string>>(); // of lines "№6: paid …"
  const prices: { name: string; sum: string }[] = [];
  for (const line of figures.split("\n")) {
    const number = /^№(\d+)/.exec(line)?.[1];
    const price = /^Price of (.+): (\d[\d\s]*) UZS$/.exec(line);
    if (price) prices.push({ name: price[1], sum: price[2].replace(/\D/g, "") });
    if (!number) continue;
    if (!own.has(number)) own.set(number, new Set());
    const into = /^№\d+: paid/.test(line) ? paid : own;
    into.set(number, new Set([...(into.get(number) ?? []), ...numbersOf(line)]));
  }
  const priceOnly = new Set(prices.map((p) => p.sum).filter((sum) => !figures.split("\n").some((line) => !line.startsWith("Price of ") && numbersOf(line).includes(sum))));
  if (IN_WORDS.test(answer) || !numbersOf(answer).every((n) => n.length < 4 || known.has(n))) return false;
  const anyOwn = new Set([...own, ...paid].flatMap(([, sums]) => [...sums]));
  let last: ReturnType<typeof agreementsIn> = [];
  return answer.split(/[;!?\n]|(?<!\bno)\.(?=\s|$)/i).every((sentence) => {
    const named = agreementsIn(sentence);
    // "№6 owes. The sum: A": a sentence without a number goes on about the one before.
    const found = named.length ? named : last.map((a) => ({ ...a, at: -1 }));
    if (named.length) last = named;
    if (!found.every((a) => own.has(a.number))) return false;
    const sums = [...sentence.matchAll(NUMBERS)].map((m) => ({ at: m.index, sum: m[0].replace(/\D/g, "") })).filter((n) => n.sum.length > 4);
    // A day beside a sum or an agreement is a fact about it; alone it may only repeat the question.
    if ((named.length || sums.length) && !datesOf(sentence).every((d) => dates.has(d))) return false;
    // A price belongs to a product that the sentence names in full, or better than the others.
    const said = goodsWords(sentence);
    const best = Math.max(0, ...prices.map((p) => hits(said, p.name).length));
    const fits = (name: string) => [best, new Set(goodsWords(name)).size].includes(hits(said, name).length);
    if (!sums.every(({ sum }) => !priceOnly.has(sum) || prices.some((p) => p.sum === sum && fits(p.name)))) return false;
    if (!found.length) return true;
    const came = PAID.test(sentence) || (SUM_OF.test(sentence) && !DEBT.test(sentence));
    // "№2 owes A, №6 owes B": a sum belongs to the agreements named just before it. When a sum comes first, to any.
    const sumFirst = sums.length > 0 && sums[0].at < found[0].at;
    return sums.every(({ at, sum }) => {
      const before = found.filter((a) => a.at < at);
      const previous = Math.max(...sums.filter((s) => s.at < at && s.at < before[before.length - 1]?.at).map((s) => s.at));
      const mine = sumFirst ? found : before.filter((a) => a.at > previous);
      if (mine.some((a) => own.get(a.number)!.has(sum) || (came && paid.get(a.number)?.has(sum)))) return true;
      // A sum of the whole store may follow, but not as the debt of one agreement: "№6 owes [the total]".
      const apart = !named.length || named.length > 1 || sentence.slice(before[before.length - 1]?.at ?? 0, at).includes(",");
      return shared.has(sum) && !anyOwn.has(sum) && apart;
    });
  });
}
