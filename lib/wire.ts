// JSON between the site and the mobile app (DECISIONS D-057). Sums are bigint and instants are Date on both sides,
// and JSON has neither, so each travels in an object of its own.

export const pack = (value: unknown) =>
  JSON.stringify(value ?? null, function (this: Record<string, unknown>, key, v) {
    const raw = this[key]; // v is a string already when raw is a Date
    return typeof raw === "bigint" ? { $n: raw.toString() } : raw instanceof Date ? { $d: raw.toISOString() } : v;
  });

export const unpack = (text: string): unknown =>
  JSON.parse(text, (_, v) => (typeof v?.$n === "string" ? BigInt(v.$n) : typeof v?.$d === "string" ? new Date(v.$d) : v));
