import { z } from "zod";
import { wholeSum } from "@/lib/receipt";

// What a model says a supplier's document shows (DECISIONS D-055). Only a proposal: code checks the sums, the seller
// checks the list and adds it.
const words = z.string().nullable().transform((v) => v?.trim() || null);
const printed = z.union([z.string(), z.number()]).nullable().transform((v) => (v === null ? null : String(v)));
// A model sometimes forgets the bracket between two rows: sixteen values are two rows of eight.
const apart = (rows: unknown) => (Array.isArray(rows) ? rows.flatMap((r) => (Array.isArray(r) && r.length > 8 && r.length % 8 === 0 ? Array.from({ length: r.length / 8 }, (_, i) => r.slice(i * 8, i * 8 + 8)) : [r])) : rows);
const answer = z.strictObject({
  kind: z.enum(["goods", "other"]),
  currency: z.string().nullable(),
  sum: printed,
  // Product, variant, brand, category, sold by IMEI or serial number, quantity, price of one, sum. A list and not an
  // object: a third fewer words to wait for.
  rows: z.preprocess(apart, z.array(z.tuple([words, words, words, words, z.boolean(), printed, printed, printed])).max(100)),
});

export type Good = {
  product: string;
  variant: string;
  brand: string | null;
  category: string | null;
  serial: boolean;
  qty: number | null;
  cost: string | null; // of one piece, with VAT; null when it is not printed in soʻm
  sure: boolean; // quantity × price is the printed sum
};
// `adds`: the rows make the printed total; null when there is no total to compare with. `vat`: VAT was printed on top
// of the price, so the cost is not the price on the paper.
export type Goods = { kind: "other" } | { kind: "goods"; rows: Good[]; foreign: boolean; vat: boolean; total: string | null; adds: boolean | null };

const sumOf = (text: string | null) => {
  const sum = text === null ? null : wholeSum(text);
  return sum === null ? null : BigInt(sum);
};
// "10", "10 dona", "1 200,00"; half a piece is no quantity.
const countOf = (text: string | null) => {
  const count = text?.replace(/(\d)\s(?=\d{3})/g, "$1").match(/^\s*(\d{1,6})(?:[.,]0*)?\D*$/)?.[1];
  return Number(count) || null;
};
// A model leaves "Smartfon" before "Apple iPhone 16 Pro" on some days and not on others, and the store would get two
// products. What is sold by IMEI begins with its maker; a case "для Apple iPhone" keeps its whole name.
const fromMaker = (name: string, maker: string | null) => name.slice(Math.max(0, ` ${name} `.toLowerCase().indexOf(` ${maker?.toLowerCase()} `)));
// The tiyin of a printed price are cut off, so the sums may differ by about a soʻm for each piece.
const near = (a: bigint, b: bigint, pieces: number) => (a > b ? a - b : b - a) <= BigInt(2 * pieces);

// A list for the seller to look over; `now`: the price of goods the store already has.
export type GoodsDocument = Omit<Extract<Goods, { kind: "goods" }>, "rows"> & { rows: (Good & { now: string | null })[] };

// null when the text is not what was asked for: then it is no answer.
export function readGoods(text: string): Goods | null {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return null;
  }
  const { success, data } = answer.safeParse(json);
  if (!success) return null;
  if (data.kind === "other" || data.rows.length === 0) return { kind: "other" };
  const foreign = data.currency !== null && data.currency !== "UZS";
  let made: bigint | null = 0n;
  let pieces = 0;
  let vat = false;
  const rows = data.rows.map(([product, variant, brand, category, serial, qtyText, priceText, sumText]): Good => {
    const [qty, price, sum] = [countOf(qtyText), sumOf(priceText), sumOf(sumText)];
    made = made === null || sum === null ? null : made + sum;
    pieces += qty ?? 1;
    const net = price !== null && qty !== null ? price * BigInt(qty) : null;
    // The sum may have VAT on top of the price: 12 % in Uzbekistan.
    const onTop = net !== null && sum !== null && !near(net, sum, qty!) && near((net * 112n) / 100n, sum, qty!);
    const sure = net !== null && sum !== null && (onTop || near(net, sum, qty!));
    vat ||= onTop;
    const cost = sure ? (sum! + BigInt(qty!) / 2n) / BigInt(qty!) : price;
    return {
      product: (serial ? fromMaker(product ?? "", brand) : (product ?? "")).slice(0, 100),
      variant: (variant ?? "").slice(0, 60),
      brand: brand?.slice(0, 60) ?? null,
      category: category?.slice(0, 60) ?? null,
      serial,
      qty,
      cost: foreign ? null : (cost?.toString() ?? null),
      sure,
    };
  });
  const total = sumOf(data.sum);
  let adds = total === null ? null : made !== null && near(made, total, pieces);
  // The column without VAT was read, or is the only one: the total says that VAT comes on top of every row.
  if (adds === false && made !== null && !vat && near((made * 112n) / 100n, total!, pieces)) {
    adds = vat = true;
    for (const r of rows) r.cost &&= ((BigInt(r.cost) * 112n + 50n) / 100n).toString();
  }
  return { kind: "goods", rows, foreign, vat: vat && !foreign, total: foreign ? null : (total?.toString() ?? null), adds };
}

// "Apple iPhone 16 Pro" + "256GB Black" and "iPhone 16 Pro 256 GB" + "black" are one thing; "Pro+" is not "Pro".
export function goodKey(brand: string | null, ...parts: string[]) {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}+]/gu, "");
  const [name, maker] = [plain(parts.join("")), plain(brand ?? "")];
  return maker && name.startsWith(maker) && name !== maker ? name.slice(maker.length) : name;
}

// What a piece is sold for: the cost and the markup, up to a whole thousand.
export const withMarkup = (cost: bigint, percent: number) => ((cost * BigInt(100 + percent) + 99_999n) / 100_000n) * 1000n;
