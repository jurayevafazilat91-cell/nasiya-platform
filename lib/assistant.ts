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

// One spelling for a name written in Latin or Cyrillic, with any apostrophe.
const LATIN: Record<string, string> = Object.fromEntries(
  "а a б b в v г g д d е e ё yo ж j з z и i й y к k л l м m н n о o п p р r с s т t у u ф f х x ц ts ч ch ш sh щ sh ы i э e ю yu я ya ў o қ q ғ g ҳ x".split(" ").flatMap((c, i, a) => (i % 2 ? [] : [[c, a[i + 1]]])),
);
const spell = (word: string) => [...word.toLowerCase()].map((c) => LATIN[c] ?? c).join("").replace(/h(?<![sc]h)/g, "x").replace(/[^a-z]/g, "");
const ENDING = /^(ning|niki|dagi|dan|lar|ni|ga|da|mi|a|u|om|oy|e|i|y)+$/;
const WORD = /[\p{L}\p{M}ʻʼ'’‘`]+/gu;
const PHONE = /(?:\+?998[\s-]?)?\(?\b\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g;

// The question without people: a customer's name becomes the numbers of their agreements, a phone is cut out.
// shortcut: a name with a typing mistake, or of somebody who is not a customer, is not recognised.
export function withoutPeople(question: string, people: { name: string; numbers: number[] }[]) {
  const known = new Map<string, Set<number>>();
  for (const { name, numbers } of people)
    for (const word of name.match(WORD) ?? []) {
      const key = spell(word);
      if (key.length < 3) continue;
      const set = known.get(key) ?? new Set();
      numbers.forEach((n) => set.add(n));
      known.set(key, set);
    }
  const find = (word: string) => {
    const w = spell(word);
    const key = known.has(w) ? w : [...known.keys()].filter((k) => w.startsWith(k) && ENDING.test(w.slice(k.length))).sort((a, b) => b.length - a.length)[0];
    return key === undefined ? undefined : known.get(key)!;
  };
  // "Karimov Ali" is one person: the numbers both words share.
  let open: { at: number; numbers: Set<number> } | undefined;
  const parts: (string | Set<number>)[] = [];
  let end = 0;
  const text = question.replace(PHONE, "(…)");
  for (const m of text.matchAll(WORD)) {
    const between = text.slice(end, m.index);
    const numbers = find(m[0]);
    if (numbers && open && /^\s*$/.test(between)) {
      const both = new Set([...open.numbers].filter((n) => numbers.has(n)));
      open.numbers = both.size ? both : new Set([...open.numbers, ...numbers]);
      parts[open.at] = open.numbers;
    } else {
      parts.push(between);
      open = numbers && { at: parts.length, numbers };
      parts.push(numbers ?? m[0]);
    }
    end = m.index + m[0].length;
  }
  parts.push(text.slice(end));
  return parts.map((p) => (typeof p === "string" ? p : p.size ? [...p].sort((a, b) => a - b).map((n) => `№${n}`).join(", ") : "(mijoz)")).join("");
}

const NUMBERS = /\d{1,3}(?:[\s.,]\d{3})+(?!\d)|\d+/g;
const numbersOf = (text: string) => (text.match(NUMBERS) ?? []).map((n) => n.replace(/\D/g, ""));

// Money is counted by code, never by a model: an answer with a sum or an agreement that it was not given is thrown
// away. Small numbers (days, how many) are not checked, and rounded "3,6 mln" is not taken.
export function onlyKnownNumbers(answer: string, given: string) {
  const known = new Set(numbersOf(given));
  const agreements = new Set([...given.matchAll(/№\s?(\d+)/g)].map((m) => m[1]));
  return (
    numbersOf(answer).every((n) => n.length < 4 || known.has(n)) &&
    [...answer.matchAll(/№\s?(\d+)/g)].every((m) => agreements.has(m[1])) &&
    !/\d\s*(mln|million|млн|миллион|mlrd|milliard|млрд|ming|тыс)/i.test(answer)
  );
}
