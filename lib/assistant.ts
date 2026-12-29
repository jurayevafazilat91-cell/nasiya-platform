import { calendarRows, DUE_AHEAD, DUE_BACK, type DueState } from "@/lib/dashboard";
import { addDays, daysBetween } from "@/lib/dates";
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
export function assistantFacts(agreements: Agreement[], today: string, store: string) {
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
      text: reminderText(daysBetween(main.dueDate, today), { amount: String(main.amount), dueDate: main.dueDate, number: String(number), store }),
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
  return [
    `Today: ${facts.today}`,
    `Sales today: ${uzs(f.salesTotal)}, ${f.salesCount} sales`,
    `Instalment money collected today: ${uzs(f.collected)}`,
    `Cash today: ${uzs(f.cash)}`,
    `All open debt: ${uzs(f.receivable)}, ${f.activeAgreements} agreements`,
    `Overdue debt: ${uzs(f.overdue)}, ${f.overdueAgreements} agreements`,
    `Due today: ${uzs(facts.due.total)}, ${facts.due.customers} customers`,
    `Due in the next ${DUE_AHEAD} days: ${uzs(facts.upcoming.total)}, ${facts.upcoming.customers} customers`,
    `Agreements to collect from (number, sum to take now, due date, state)${all.length > MAX_ROWS ? `, the first ${MAX_ROWS} of ${all.length}` : ""}:`,
    ...all.slice(0, MAX_ROWS).map((r) => {
      const late = daysBetween(r.dueDate, facts.today);
      return `№${r.number}, ${uzs(r.amount)}, ${r.dueDate}, ${late > 0 ? `${late} days late` : late === 0 ? "due today" : `in ${-late} days`}${r.disputed ? ", disputed" : ""}`;
    }),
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
const COMMON = new Set("kim ay an ba sha sa na ne da za pa ta men sen bir kan pal bar sana jami".split(" "));
const WORD = /[\p{L}\p{M}ʻʼ'’‘`]+/gu;
const GAP = "[\\s().\\-\\u2010-\\u2015\\u2212]*";
// Phones, bank cards, passports, personal numbers (PINFL), addresses of mail and Telegram.
const PRIVATE = new RegExp(
  [
    "[^\\s@]+@[^\\s@]+\\.[^\\s@]+|@\\w{4,}",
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
  const add = (key: string, numbers: number[]) => known.set(key, new Set([...(known.get(key) ?? []), ...numbers]));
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
  const find = (word: string) => {
    const w = spell(word);
    const key = known.has(w) ? w : stems.find(({ stem }) => w.startsWith(stem) && (stem.length > 4 || ENDING.test(w.slice(stem.length))))?.key;
    return key === undefined ? undefined : { numbers: known.get(key)!, common: COMMON.has(key) };
  };
  const text = question.replace(PRIVATE, "(…)");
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

const NUMBERS = /\d{1,3}(?:[\s.,'ʻʼ‘’`]\d{3})+(?!\d)|\d+/g;
const numbersOf = (text: string) => (text.match(NUMBERS) ?? []).map((n) => n.replace(/\D/g, ""));
const AGREEMENT = /№\s?(\d+)|(?<!\d)(\d+)-(?:son\p{L}*\s+)?(?:shartnoma|шартнома|договор)|(?:shartnoma|договор(?:а|у|е|ом)?)\s+(\d+)(?!\d)/giu;
const agreementsIn = (text: string) => [...text.matchAll(AGREEMENT)].map((m) => ({ at: m.index, number: m[1] ?? m[2] ?? m[3] }));
// Sums in words or cut short cannot be compared: "1,2 mln", "bir million", "500k".
const IN_WORDS = /(?<!\p{L})(?:mln|million|mlrd|milliard|ming|млн|миллион|млрд|миллиард|тыс|минг)|\d\s?[kmкм](?!\p{L})/iu;
const TOTAL = /jami|hammasi|umumiy|всего|итого|общ/iu;

// Money is counted by code, never by a model. An answer is thrown away when it has a sum or an agreement that is not
// in the figures, or gives an agreement the sum of another. Small numbers (days, how many) are not checked.
export function onlyKnownNumbers(answer: string, figures: string) {
  const known = new Set(numbersOf(figures));
  const own = new Map<string, Set<string>>();
  for (const line of figures.split("\n")) {
    const number = /^№(\d+)/.exec(line)?.[1];
    if (number) own.set(number, new Set([...(own.get(number) ?? []), ...numbersOf(line)]));
  }
  if (IN_WORDS.test(answer) || !numbersOf(answer).every((n) => n.length < 4 || known.has(n))) return false;
  return answer.split(/[;!?\n]|\.(?=\s|$)/).every((sentence) => {
    const found = agreementsIn(sentence);
    if (!found.every((a) => own.has(a.number))) return false;
    const sums = [...sentence.matchAll(NUMBERS)].map((m) => ({ at: m.index, sum: m[0].replace(/\D/g, "") })).filter((n) => n.sum.length > 4);
    if (!found.length || TOTAL.test(sentence)) return true;
    // "№2 owes A, №6 owes B": a sum belongs to the agreements named just before it. When a sum comes first, to any.
    const sumFirst = sums.length > 0 && sums[0].at < found[0].at;
    return sums.every(({ at, sum }) => {
      const before = found.filter((a) => a.at < at);
      const previous = Math.max(-1, ...sums.filter((s) => s.at < at && s.at < before[before.length - 1]?.at).map((s) => s.at));
      const mine = sumFirst ? found : before.filter((a) => a.at > previous);
      return mine.some((a) => own.get(a.number)!.has(sum));
    });
  });
}
