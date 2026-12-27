import { describe, expect, it } from "vitest";
import { assistantFacts } from "@/lib/assistant";

const today = "2026-12-26";
const agreement = (id: string, dueDate: string, amount: bigint, { customerId = id, paidOn = null as string | null, disputed = false } = {}) => ({
  id,
  number: 7,
  disputed,
  customerId,
  customerName: `Demo ${id}`,
  phone: "998900000001",
  payments: [{ seq: 1, dueDate, amount, paidOn }],
});
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe("assistantFacts", () => {
  it("adds up what is late, due today and coming, and leaves out what is paid or further away", () => {
    const facts = assistantFacts(
      [agreement("late", "2026-12-15", 1_666_000n), agreement("now", today, 600_000n), agreement("soon", "2026-12-29", 100_000n), agreement("later", "2027-01-20", 900_000n), agreement("paid", "2026-12-20", 500_000n, { paidOn: "2026-12-20" })],
      today,
      "Demo",
    );
    expect([facts.overdue.total, facts.due.total, facts.upcoming.total]).toEqual([1_666_000n, 600_000n, 100_000n]);
    expect(ids(facts.biggest)).toEqual(["late", "now", "soon"]);
  });

  it("counts a customer with two agreements once", () => {
    const facts = assistantFacts([agreement("a", today, 1n, { customerId: "one" }), agreement("b", today, 1n, { customerId: "one" })], today, "Demo");
    expect([facts.due.rows.length, facts.due.customers]).toEqual([2, 1]);
  });

  it("puts today's customers first and keeps a place for the longest overdue", () => {
    const due = ["a", "b", "c", "d"].map((id) => agreement(id, today, 1n));
    expect(ids(assistantFacts(due, today, "Demo").first)).toEqual(["a", "b", "c"]);
    const late = [agreement("new", "2026-12-24", 1n), agreement("old", "2026-12-01", 1n)];
    expect(ids(assistantFacts([...due, ...late], today, "Demo").first)).toEqual(["a", "b", "old"]);
    expect(ids(assistantFacts(late, today, "Demo").first)).toEqual(["old", "new"]);
  });

  it("keeps the mark of a disputed agreement, so nobody is reminded unknowingly", () => {
    const { due } = assistantFacts([agreement("a", today, 1n, { disputed: true }), agreement("b", today, 1n)], today, "Demo");
    expect(due.rows.map((r) => r.disputed)).toEqual([true, false]);
  });

  it("writes the reminder the store already sends", () => {
    const [row] = assistantFacts([agreement("now", today, 600_000n)], today, "Demo Texnika").due.rows;
    expect(row.text).toBe("Eslatma: bugun 600\u00a0000 soʻm toʻlov muddati. Shartnoma №7. Demo Texnika");
  });
});
