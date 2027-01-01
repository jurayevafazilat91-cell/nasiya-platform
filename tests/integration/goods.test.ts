import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProduct, getProduct, listProducts, updateProduct } from "@/server/services/catalog";
import { addGoods, GOODS_PHOTOS_A_DAY, type GoodInput, readGoodsPhoto } from "@/server/services/goods";
import { actor, adminQuery, createTenant } from "../helpers";

const callAi = vi.hoisted(() => vi.fn());
vi.mock("@/server/ai/router", () => ({ callAi }));

let owner: Awaited<ReturnType<typeof actor>>;
let tenantId: string;
beforeEach(async () => {
  const t = await createTenant();
  tenantId = t.tenantId;
  owner = await actor(t.userId, t.slug);
  callAi.mockReset();
});
const good = (o: Partial<GoodInput> = {}): GoodInput => ({ product: "Apple Demofon 16 Pro", variant: "256GB Black", brand: "Apple", category: "Smartfon", serial: true, price: 17_864_000n, cost: 16_240_000n, ...o });
const shelf = async () => (await listProducts(owner)).map((p) => ({ name: p.name, serial: p.isSerialized, variants: p.variants.map((v) => [v.name, v.sku, v.price, v.cost]) }));

describe("goods from a supplier's document", () => {
  it("reads the rows, says what the store already has, and writes nothing but the count", async () => {
    await createProduct(owner, { name: "Demofon 16 Pro 256GB", brand: null, category: null, isSerialized: true, warrantyMonths: null }, { name: "black", sku: "D16", barcode: null, price: 15_000_000n, cost: 1n });
    const rows = ["Black", "Natural"].map((c) => ["Apple Demofon 16 Pro", `256GB ${c}`, "Apple", "Smartfon", true, "10", "14 500 000", "162 400 000"]);
    callAi.mockResolvedValue({ ok: true, text: JSON.stringify({ kind: "goods", currency: "UZS", sum: "324 800 000", rows }), model: "test" });
    const read = await readGoodsPhoto(owner, new Uint8Array([0xff, 0xd8, 0xff]));
    expect(read).toMatchObject({ adds: true, rows: [{ cost: "16240000", now: "15000000" }, { cost: "16240000", now: null }] });
    expect(callAi.mock.calls[0]).toMatchObject(["goods", { image: "data:image/jpeg;base64,/9j/" }, expect.any(Function)]);
    expect(await shelf()).toHaveLength(1);
    expect(await adminQuery("select action, diff from audit_logs where tenant_id = $1 and action like 'assistant%'", [tenantId])).toEqual([{ action: "assistant.goods", diff: null }]);
    for (let i = 1; i < GOODS_PHOTOS_A_DAY; i++) await readGoodsPhoto(owner, new Uint8Array(3));
    await expect(readGoodsPhoto(owner, new Uint8Array(3))).rejects.toMatchObject({ code: "assistantLimit" });
  });

  it("puts the colours of one model into one product, and adds nothing twice", async () => {
    const goods = [good(), good({ variant: "256GB Natural" }), good({ product: "Чехол", variant: "", brand: null, serial: false, price: 30_000n, cost: 27_000n })];
    const both = await Promise.all([addGoods(owner, goods), addGoods(owner, goods)]); // pressed twice
    expect(both.sort((a, b) => b.added - a.added)).toEqual([{ added: 3, updated: 0 }, { added: 0, updated: 0 }]);
    expect(await shelf()).toEqual([
      { name: "Apple Demofon 16 Pro", serial: true, variants: [["256GB Black", "DEMOFON-16-PRO-256GB-BLACK", 17_864_000n, 16_240_000n], ["256GB Natural", "DEMOFON-16-PRO-256GB-NATURAL", 17_864_000n, 16_240_000n]] },
      { name: "Чехол", serial: false, variants: [["", "ЧЕХОЛ", 30_000n, 27_000n]] },
    ]);
    expect(await adminQuery("select action from audit_logs where tenant_id = $1 and action ~ '^(product|variant)' order by action", [tenantId])).toEqual([{ action: "product.create" }, { action: "product.create" }, { action: "variant.create" }]);
  });

  it("gives goods the store already has the new price and cost, and puts them on sale again", async () => {
    const product = { name: "Demofon 16 Pro", brand: "Apple", category: null, isSerialized: true, warrantyMonths: 12 };
    const { id } = await createProduct(owner, product, { name: "256 GB black", sku: "D16", barcode: "123", price: 15_000_000n, cost: 14_000_000n });
    await updateProduct(owner, id, { ...product, isActive: false });
    expect(await addGoods(owner, [good()])).toEqual({ added: 0, updated: 1 });
    const { product: after, variants } = await getProduct(owner, id);
    expect(after).toMatchObject({ name: "Demofon 16 Pro", warrantyMonths: 12, isActive: true });
    expect(variants).toMatchObject([{ name: "256 GB black", sku: "D16", barcode: "123", price: 17_864_000n, cost: 16_240_000n }]);
  });

  it("finds a free SKU, and leaves another store alone", async () => {
    const t = await createTenant();
    const other = await actor(t.userId, t.slug);
    await createProduct(other, { name: "Kabel", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "KABEL", barcode: null, price: 1n, cost: 1n });
    await createProduct(owner, { name: "Boshqa", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "KABEL", barcode: null, price: 1n, cost: 1n });
    expect(await addGoods(owner, [good({ product: "Kabel", variant: "", brand: null })])).toEqual({ added: 1, updated: 0 });
    expect((await shelf()).find((p) => p.name === "Kabel")!.variants[0][1]).toBe("KABEL-2");
    expect((await listProducts(other))[0].variants[0].price).toBe(1n);
  });

  it("adds all or nothing", async () => {
    await expect(addGoods(owner, [good(), good({ variant: "x", price: -1n })])).rejects.toThrow();
    expect(await shelf()).toEqual([]);
  });
});
