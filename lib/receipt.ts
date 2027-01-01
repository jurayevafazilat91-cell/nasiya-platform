import { z } from "zod";
import { isIsoDate } from "@/lib/dates";

// What a model says a receipt shows (DECISIONS D-049). Only a proposal: the seller checks it and submits the form.
const answer = z.strictObject({ kind: z.enum(["paid", "failed", "other"]), amount: z.string().max(40).nullable(), date: z.string().nullable() });

export type Receipt = { kind: "paid" | "failed" | "other"; amount: string | null; date: string | null };

// "2,340,000.00", "1.875.000,00", "−500 000": whole soʻm as digits, or null when it is not one plain sum.
export function wholeSum(printed: string) {
  const sum = printed.trim().replace(/^[-+−–]\s*/, "").replace(/\s*(?:UZS|soʻm|so['‘’`]?m|сум)\.?$/i, "").replace(/[.,]\d{2}$/, "");
  return /^\d{1,3}(?:([\s.,'])\d{3})(?:\1\d{3})*$|^\d+$/.test(sum) ? sum.replace(/\D/g, "").replace(/^0+/, "").slice(0, 16) || null : null;
}

// null when the text is not what was asked for: then it is no answer.
export function readReceipt(text: string): Receipt | null {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return null;
  }
  const { success, data } = answer.safeParse(json);
  if (!success) return null;
  if (data.kind !== "paid") return { kind: data.kind, amount: null, date: null };
  const amount = data.amount === null ? null : wholeSum(data.amount);
  if (data.amount !== null && amount === null) return null;
  // A day that cannot be read is no "no day": the page would not say that the receipt is old.
  if (data.date !== null && !isIsoDate(data.date)) return null;
  return { kind: "paid", amount, date: data.date };
}
