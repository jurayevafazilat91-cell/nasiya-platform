// UZS amounts are whole soʻm held as bigint end to end (DECISIONS D-009): Postgres BIGINT, Drizzle
// bigint mode, strings in JSON. This is the only formatter and parser; no floating point on money.
// Digits are grouped by hand, not with Intl, so server and browser print the same string (D-002).

export function formatUzs(value: bigint | string | number): string {
  const v = BigInt(value);
  const digits = (v < 0n ? -v : v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  return v < 0n ? `−${digits}` : digits;
}

// "1 250 000", "1250000" → 1250000n. Whole soʻm only, at most 15 digits; anything else is null.
export function parseUzs(input: string): bigint | null {
  const digits = input.replace(/[\s\u00a0]/g, "");
  return /^\d{1,15}$/.test(digits) ? BigInt(digits) : null;
}

// part / whole as a percentage with one decimal ("12.5"), rounded down; "0" when whole is 0.
export function percent(part: bigint, whole: bigint): string {
  if (whole === 0n) return "0";
  const tenths = (part * 1000n) / whole;
  return tenths % 10n === 0n ? (tenths / 10n).toString() : `${tenths / 10n}.${tenths % 10n}`;
}

// The same for a share on screen: to the nearest tenth, so that the shares of a whole add up to about 100.
export function share(part: bigint, whole: bigint): string {
  if (whole <= 0n) return "0";
  const tenths = ((part < 0n ? -part : part) * 2000n + whole) / (2n * whole);
  return `${part < 0n && tenths > 0n ? "−" : ""}${tenths / 10n}${tenths % 10n ? `.${tenths % 10n}` : ""}`;
}

export const sum = (values: Iterable<bigint>) => [...values].reduce((a, b) => a + b, 0n);
export const min = (a: bigint, b: bigint) => (a < b ? a : b);

// What a piece is sold for: the cost and the markup, up to a whole thousand.
export const withMarkup = (cost: bigint, percent: number) => ((cost * BigInt(100 + percent) + 99_999n) / 100_000n) * 1000n;
