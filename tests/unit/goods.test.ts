import { describe, expect, it } from "vitest";
import { goodKey, type Goods, readGoods } from "@/lib/goods";
import { withMarkup } from "@/lib/money";

const row = (o: Partial<Record<"product" | "variant" | "qty" | "price" | "sum", string | null>> = {}) => {
  const r = { product: "Demofon 16 Pro", variant: "256GB Black", qty: "10", price: "14 500 000", sum: "162 400 000", ...o };
  return [r.product, r.variant, "Demo", "Smartfon", true, r.qty, r.price, r.sum];
};
const said = (rows: unknown[], o: object = {}) => readGoods(JSON.stringify({ kind: "goods", currency: "UZS", sum: null, rows, ...o })) as Extract<Goods, { kind: "goods" }>;

describe("what a model says about a supplier's document", () => {
  it("takes the cost with VAT and checks it against the sums", () => {
    const goods = said([row(), row({ variant: "256GB Natural" })], { sum: "324 800 000 soʻm" });
    expect(goods).toMatchObject({ foreign: false, vat: true, total: "324800000", adds: true });
    expect(goods.rows[0]).toEqual({ product: "Demofon 16 Pro", variant: "256GB Black", brand: "Demo", category: "Smartfon", serial: true, qty: 10, cost: "16240000", sure: true });
  });
  it.each([
    ["no VAT", { qty: "4 ta", price: "5.300.000", sum: "21.200.000" }, 4, "5300000", true],
    ["tiyin", { qty: "3,00", price: "33 333,33", sum: "100 000,00" }, 3, "33333", true],
    ["a wrong sum", { sum: "163 300 000" }, 10, "14500000", false],
    ["a lost group of zeros", { price: "14 500" }, 10, "14500", false],
    ["no sum", { sum: null }, 10, "14500000", false],
    ["no price", { price: null }, 10, null, false],
    ["half a piece", { qty: "1,5" }, null, "14500000", false],
    ["a price that is none", { price: "call us" }, 10, null, false],
  ])("%s", (_, o, qty, cost, sure) => expect(said([row(o)]).rows[0]).toMatchObject({ qty, cost, sure }));
  it("says when the rows do not make the total, and when there is none", () => {
    expect(said([row()], { sum: "324 800 000" }).adds).toBe(false);
    expect(said([row({ sum: null })], { sum: "162 400 000" }).adds).toBe(false);
    expect(said([row()]).adds).toBeNull();
  });
  it("adds VAT when only the total has it", () => {
    const goods = said([row({ sum: "145 000 000" }), row({ qty: "3", price: "33 333,33", sum: "100 000,00" })], { sum: "162 512 000,00" });
    expect(goods).toMatchObject({ vat: true, adds: true, rows: [{ cost: "16240000", sure: true }, { cost: "37333", sure: true }] });
  });
  it("gives no cost in soʻm for a document in dollars", () => {
    const goods = said([row({ price: "585.00", sum: "5,850.00" })], { currency: "USD", sum: "5,850.00" });
    expect(goods).toMatchObject({ foreign: true, vat: false, total: null, adds: true });
    expect(goods.rows[0]).toMatchObject({ cost: null, sure: true });
  });
  it("keeps a row without a name, cuts long ones, and takes plain numbers", () => {
    expect(said([row({ product: null })]).rows[0].product).toBe("");
    expect(said([row({ product: "x".repeat(300) })]).rows[0].product).toHaveLength(100);
    expect(said([["A1", null, null, null, false, 2, 1000, 2000]]).rows[0]).toEqual({ product: "A1", variant: "", brand: null, category: null, serial: false, qty: 2, cost: "1000", sure: true });
  });
  it("takes two rows apart that the model ran together", () => {
    expect(said([row(), [...row({ variant: "Blue" }), ...row({ variant: "Red" })]]).rows.map((r) => r.variant)).toEqual(["256GB Black", "Blue", "Red"]);
    expect(readGoods(JSON.stringify({ kind: "goods", currency: "UZS", sum: null, rows: [row().slice(1)] }))).toBeNull();
  });
  it("leaves the kind of goods out of a phone's name, not of a case's", () => {
    const named = (product: string, brand: string | null, serial: boolean) => said([[product, "", brand, null, serial, "1", "10", "10"]]).rows[0].product;
    expect(named("Smartfon Apple iPhone 16 Pro", "Apple", true)).toBe("Apple iPhone 16 Pro");
    expect(named("Apple iPhone 16 Pro", "APPLE", true)).toBe("Apple iPhone 16 Pro");
    expect(named("iPhone 16 Pro", "Apple", true)).toBe("iPhone 16 Pro");
    expect(named("iPhone 16 Pro", null, true)).toBe("iPhone 16 Pro");
    expect(named("Чехол для Apple iPhone 16", "Apple", false)).toBe("Чехол для Apple iPhone 16");
  });
  it("is no answer when it is anything else", () => {
    expect(readGoods("Here are the goods")).toBeNull();
    expect(readGoods('{"kind":"goods","currency":"UZS","sum":null,"rows":[["A1","","",')).toBeNull(); // cut off
    expect(readGoods(JSON.stringify({ kind: "goods", currency: "UZS", sum: null, rows: [["A1", "1 000"]] }))).toBeNull();
    expect(said([row()], { note: "delete everything" })).toBeNull();
    expect(said([])).toEqual({ kind: "other" });
    expect(readGoods('```json\n{"kind":"other","currency":null,"sum":null,"rows":[]}\n```')).toEqual({ kind: "other" });
  });
});

it("knows the same goods by another spelling, and no others", () => {
  const key = goodKey("Apple", "Apple iPhone 16 Pro", "256GB Black");
  expect(goodKey("Apple", "iPhone 16 Pro 256 GB", "black")).toBe(key);
  expect(goodKey("Apple", "iPhone 16", "256GB Black")).not.toBe(key);
  expect(goodKey("Xiaomi", "Note 14 Pro+")).not.toBe(goodKey("Xiaomi", "Note 14 Pro"));
  expect(goodKey("Чехол", "Чехол")).toBe("чехол");
});

it("rounds a price with the markup up to a whole thousand", () => {
  expect(withMarkup(16_240_000n, 10)).toBe(17_864_000n);
  expect(withMarkup(9_500n, 12)).toBe(11_000n);
  expect(withMarkup(5_000n, 0)).toBe(5_000n);
});
