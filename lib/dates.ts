// Business dates are "YYYY-MM-DD" strings in the store's timezone (Asia/Tashkent, UTC+5, no DST);
// instants are Date (timestamptz, UTC). Calendar arithmetic runs on UTC dates so the machine's
// timezone never shifts a day (DECISIONS D-009).

export const BUSINESS_TZ = "Asia/Tashkent";

function parts(at: Date, timeZone: string, withTime = false) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const } : {}),
  });
  const p = Object.fromEntries(fmt.formatToParts(at).map((x) => [x.type, x.value]));
  return p as Record<"year" | "month" | "day" | "hour" | "minute", string>;
}

// Today (or the day of `at`) in the business timezone.
export function businessDate(at = new Date(), timeZone = BUSINESS_TZ): string {
  const p = parts(at, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

const split = (date: string) => date.split("-").map(Number) as [number, number, number];
const iso = (d: Date) => d.toISOString().slice(0, 10);

// Years 1000–2999: the day after 9999-12-31 has no "YYYY-MM-DD".
export function isIsoDate(value: string) {
  const at = new Date(`${value}T00:00:00Z`);
  return /^[12]\d{3}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(at.getTime()) && iso(at) === value;
}

export function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// The same day `months` later, clamped to the month's last day. Always anchored on `date`'s own
// day, so a schedule from 31 Jan runs 28/29 Feb, 31 Mar, 30 Apr (not 28 Mar).
export function addMonthsClamped(date: string, months: number): string {
  const [y, m, d] = split(date);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return iso(new Date(Date.UTC(year, month - 1, Math.min(d, daysInMonth(year, month)))));
}

// First day of the calendar quarter of `date`.
export function quarterStart(date: string): string {
  const [y, m] = split(date);
  return iso(new Date(Date.UTC(y, m - 1 - ((m - 1) % 3), 1)));
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = split(date);
  return iso(new Date(Date.UTC(y, m - 1, d + days)));
}

// Whole days from a to b (positive when b is later).
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

// Display formats from the PRD: DD.MM.YYYY and DD.MM.YYYY HH:mm in the business timezone.
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d}.${m}.${y}`;
}

// "28.11 – 27.12.2026"; the first year only when it is another one, a single day once.
export function formatRange(from: string, to: string): string {
  if (from === to) return formatDate(to);
  return `${from.slice(0, 4) === to.slice(0, 4) ? formatDate(from).slice(0, 5) : formatDate(from)} – ${formatDate(to)}`;
}

// The period a seller chose day by day: in order and at most a year long (validation.ts dateRange). The day chosen last stays.
export function fitPeriod(from: string, to: string, chosen: "from" | "to"): { from: string; to: string } {
  if (chosen === "to") return { from: [addMonthsClamped(to, -12), [from, to].sort()[0]].sort()[1], to };
  return { from, to: [addMonthsClamped(from, 12), [from, to].sort()[1]].sort()[0] };
}

export function formatDateTime(at: Date | string, timeZone = BUSINESS_TZ): string {
  const p = parts(new Date(at), timeZone, true);
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`;
}

const NAMED = { full: { dateStyle: "full" }, month: { month: "long" }, weekday: { weekday: "long" }, short: { weekday: "short" } } as const;
const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const UZ_WEEKDAYS = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];

// A business date in words. The Uzbek names are ours because Cloudflare's runtime has none: Intl (and
// next-intl's formatter) gives "2026 M12 30, Wed" there, but the right words in Node, so tests never show it.
export function formatNamed(date: string, style: keyof typeof NAMED, locale: string): string {
  const at = new Date(`${date}T00:00:00Z`);
  if (locale !== "uz") return new Intl.DateTimeFormat(locale, { ...NAMED[style], timeZone: "UTC" }).format(at);
  const month = UZ_MONTHS[at.getUTCMonth()];
  const weekday = UZ_WEEKDAYS[at.getUTCDay()];
  return { full: `${weekday}, ${at.getUTCDate()}-${month}, ${at.getUTCFullYear()}`, month, weekday, short: weekday.slice(0, 2) }[style];
}

// [start, end) instants covering business days `from`..`to` inclusive, for timestamptz filters.
export function dayRange(from: string, to: string): { start: Date; end: Date } {
  // Tashkent is UTC+5 all year.
  return { start: new Date(`${from}T00:00:00+05:00`), end: new Date(`${addDays(to, 1)}T00:00:00+05:00`) };
}
