import { describe, expect, it } from "vitest";
import { addLine, setLineQty, lineKey, syncLines, type CartLine } from "./cart";

const base: Omit<CartLine, "key" | "quantity"> = { productId: "p1", slug: "p1", name: "P", image: "/x", price: 1000, stock: 3 };

describe("cart lines", () => {
  it("adds a new line and merges same product+variant", () => {
    let lines = addLine([], { ...base, color: "Qora" }, 1);
    lines = addLine(lines, { ...base, color: "Qora" }, 1);
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(2);
    expect(lines[0].key).toBe(lineKey("p1", "Qora", undefined));
  });
  it("keeps different variants on separate lines", () => {
    const lines = addLine(addLine([], { ...base, color: "Qora" }, 1), { ...base, color: "Oq" }, 1);
    expect(lines).toHaveLength(2);
  });
  it("never exceeds stock", () => {
    const lines = addLine(addLine([], base, 2), base, 5);
    expect(lines[0].quantity).toBe(3);
  });
  it("setLineQty clamps between 1 and stock", () => {
    const lines = addLine([], base, 1);
    expect(setLineQty(lines, lines[0].key, 0)[0].quantity).toBe(1);
    expect(setLineQty(lines, lines[0].key, 99)[0].quantity).toBe(3);
  });
});

describe("syncLines", () => {
  it("takes current price/stock from the server, clamps qty, drops removed products", () => {
    const lines = addLine(addLine([], base, 3), { ...base, productId: "gone", slug: "gone" }, 1);
    const synced = syncLines(lines, [{ id: "p1", name: "P2", price: 1500, stock: 2 }]);
    expect(synced).toHaveLength(1);
    expect(synced[0]).toMatchObject({ name: "P2", price: 1500, stock: 2, quantity: 2 });
  });
  it("returns the same array when nothing changed (no re-render loop)", () => {
    const lines = addLine([], base, 1);
    expect(syncLines(lines, [{ id: "p1", name: "P", price: 1000, stock: 3 }])).toBe(lines);
  });
});
