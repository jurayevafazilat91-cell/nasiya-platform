import { beforeEach, describe, expect, it, vi } from "vitest";

const photo = vi.hoisted(() => vi.fn());
vi.mock("@/server/auth/session", () => ({ requireMember: async () => ({ tenant: { id: "t" } }) }));
vi.mock("@/server/services/receipt", () => ({ readReceiptPhoto: photo }));

const { readReceipt } = await import("@/lib/receipt");
const { POST } = await import("@/app/api/receipt/[slug]/route");

const said = (o: object) => readReceipt(JSON.stringify({ kind: "paid", amount: "500 000", date: "2026-12-28", ...o }));

describe("what a model says about a receipt", () => {
  it.each([
    ["500 000", "500000"],
    ["2,340,000.00", "2340000"],
    ["1.875.000,00", "1875000"],
    ["−1 250 000,00 сум", "1250000"],
    ["1'500'000 soʻm", "1500000"],
    ["45000", "45000"],
    ["1.250", "1250"],
  ])("%s", (amount, sum) => expect(said({ amount })).toEqual({ kind: "paid", amount: sum, date: "2026-12-28" }));
  it.each(["500 000 + 5 000", "1,2 mln", "12.5", "0", "", "8600 1234 5678 9012"])("takes no sum from %j", (amount) => expect(said({ amount })).toBeNull());
  it("takes no sum from a payment that did not go through", () => {
    expect(said({ kind: "failed" })).toEqual({ kind: "failed", amount: null, date: null });
    expect(said({ kind: "other" })).toEqual({ kind: "other", amount: null, date: null });
  });
  it("refuses a day that is none, and anything else", () => {
    expect(said({ date: "2026-02-31" })).toBeNull();
    expect(said({ date: "29.12.2026" })).toBeNull();
    expect(said({ date: null })).toMatchObject({ amount: "500000", date: null });
    expect(said({ amount: null })).toMatchObject({ kind: "paid", amount: null });
    expect(said({ note: "send it" })).toBeNull();
    expect(readReceipt("The sum is 500 000")).toBeNull();
    expect(readReceipt('```json\n{"kind":"other","amount":null,"date":null}\n```')).toMatchObject({ kind: "other" });
  });
});

describe("the receipt route", () => {
  beforeEach(() => void photo.mockReset().mockResolvedValue({ kind: "other", amount: null, date: null }));
  const post = (bytes: number[], length: string | null = String(bytes.length)) =>
    POST(new Request("http://localhost/api/receipt/demo", { method: "POST", headers: length === null ? {} : { "content-length": length }, body: new Uint8Array(bytes) }), { params: Promise.resolve({ slug: "demo" }) });
  it("takes a JPEG only, and not a big one", async () => {
    expect((await post([0xff, 0xd8, 0xff, 1])).status).toBe(200);
    expect((await post([0x89, 0x50, 0x4e, 0x47])).status).toBe(415);
    expect((await post([0xff, 0xd8, 0xff, 1], "2000001")).status).toBe(413);
    expect((await post([0xff, 0xd8, 0xff, 1], null)).status).toBe(413);
    expect(photo).toHaveBeenCalledTimes(1);
  });
});
