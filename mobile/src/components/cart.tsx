import { randomUUID } from "expo-crypto";
import { createContext, type ReactNode, use, useState } from "react";
import { addMonthsClamped, businessDate } from "@/lib/dates";
import { parseUzs, sum } from "@/lib/money";
import type { Answer } from "~/lib/api";

// The sale being put together, shared by its pages (app/sell). Sums are digits as typed; the server prices and checks
// everything again.

type Good = Answer<"goods">[number];
export type Line = { key: string; variantId: string; label: string; price: bigint; isSerialized: boolean; serial: string; qty: number; discount: string };
export type Buyer = { id: string; fullName: string; phone: string };
export type SoldBefore = { serial: string; saleId: string; number: number; date: string };
type Cart = {
  lines: Line[];
  type: "cash" | "installment";
  method: "cash" | "card" | "transfer";
  customer: Buyer | null;
  markup: string;
  downPayment: string;
  count: number;
  firstDue: string;
  downMethod: "cash" | "card" | "transfer";
  sold: SoldBefore[]; // devices of the cart that were sold before
  resell: boolean; // and the seller's word that they came back
};

const big = (digits: string) => parseUzs(digits) ?? 0n;
export const lineTotal = (l: Line) => l.price * BigInt(l.qty) - big(l.discount);

function useNewCart() {
  // One key for one cart: sent again after a lost answer, nothing is sold twice.
  const [idempotencyKey] = useState(randomUUID);
  const [cart, setCart] = useState<Cart>(() => ({
    lines: [],
    type: "cash",
    method: "cash",
    customer: null,
    markup: "",
    downPayment: "",
    count: 6,
    firstDue: addMonthsClamped(businessDate(), 1),
    downMethod: "cash",
    sold: [],
    resell: false,
  }));
  const change = (patch: Partial<Cart>) => setCart((c) => ({ ...c, ...patch }));
  const setLines = (next: (lines: Line[]) => Line[]) => setCart((c) => ({ ...c, lines: next(c.lines), sold: [], resell: false }));
  const changeLine = (key: string, patch: Partial<Line>) => setLines((lines) => lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  return {
    ...cart,
    total: sum(cart.lines.map(lineTotal)),
    change,
    changeLine,
    removeLine: (key: string) => setLines((lines) => lines.filter((l) => l.key !== key)),
    add(good: Good) {
      // Each item sold by IMEI or serial number is a line of its own.
      const same = good.isSerialized ? undefined : cart.lines.find((l) => l.variantId === good.variantId);
      if (same) return changeLine(same.key, { qty: same.qty + 1 });
      setLines((lines) => [...lines, { key: randomUUID(), variantId: good.variantId, label: `${good.productName} ${good.variantName}`.trim(), price: BigInt(good.price), isSerialized: good.isSerialized, serial: "", qty: 1, discount: "" }]);
    },
    quoteInput: () => ({ cashPrice: sum(cart.lines.map(lineTotal)).toString(), markup: cart.markup || "0", downPayment: cart.downPayment || "0", count: cart.count, firstDue: cart.firstDue }),
    saleInput: () => ({
      customerId: cart.customer?.id ?? null,
      type: cart.type,
      method: cart.method,
      idempotencyKey,
      lines: cart.lines.map((l) => ({ variantId: l.variantId, serial: l.isSerialized ? l.serial : null, qty: l.qty, discount: l.discount || "0" })),
      terms: cart.type === "installment" ? { markup: cart.markup || "0", downPayment: cart.downPayment || "0", count: cart.count, firstDue: cart.firstDue, downMethod: cart.downMethod } : null,
      resold: cart.resell ? cart.sold.map((s) => s.serial) : [],
    }),
  };
}

const CartContext = createContext<ReturnType<typeof useNewCart> | null>(null);
export const CartProvider = ({ children }: { children: ReactNode }) => <CartContext value={useNewCart()}>{children}</CartContext>;
export function useCart() {
  const cart = use(CartContext);
  if (!cart) throw new Error("useCart outside of app/sell");
  return cart;
}
