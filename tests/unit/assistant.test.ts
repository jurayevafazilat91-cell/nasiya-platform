import { describe, expect, it } from "vitest";
import { assistantFacts, customerLines, promises } from "@/lib/assistant";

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

describe("what a customer's question is answered from", () => {
  const item = (dueDate: string, amount: bigint, paid = 0n) => ({ dueDate, amount, paid });
  const lines = (...agreements: Parameters<typeof customerLines>[0]) => customerLines(agreements, "2027-01-10").join("\n").replaceAll("\u00a0", " ");

  it("counts what is late, what is next and what is left", () => {
    const text = lines({ number: 6, total: 900_000n, paid: 350_000n, items: [item("2026-12-05", 300_000n, 300_000n), item("2027-01-05", 300_000n, 50_000n), item("2027-02-05", 300_000n)] });
    expect(text).toContain("№6: whole debt left 550 000 UZS of 900 000 UZS");
    expect(text).toContain("№6: late now 250 000 UZS, the oldest since 2027-01-05, 5 days");
    expect(text).toContain("№6: next payment 300 000 UZS on 2027-02-05, in 26 days");
    expect(text).toContain("№6: 2 payments left to make: 250 000 UZS on 2027-01-05; 300 000 UZS on 2027-02-05");
    expect(text).toContain("№6: to pay until the end of this month (2027-01-31), what is late included, 250 000 UZS");
    expect(text).not.toContain("All agreements");
  });

  it("adds up several agreements, and says so when nothing is owed", () => {
    const text = lines({ number: 1, total: 100_000n, paid: 0n, items: [item("2027-01-10", 100_000n)] }, { number: 2, total: 50_000n, paid: 0n, items: [item("2027-01-01", 50_000n)] });
    expect(text).toContain("All agreements together: whole debt left 150 000 UZS, late now 50 000 UZS");
    expect(text).toContain("№1: next payment 100 000 UZS on 2027-01-10, today");
    expect(lines()).toContain("owes nothing");
  });

  it("knows a promise of the store when it sees one", () => {
    for (const said of ["Sizga chegirma bor.", "Qarzingiz kechirildi.", "3 kun kechiktirishingiz mumkin.", "Вам разрешена отсрочка.", "Скидка 10%"]) expect(promises(said)).toBe(true);
    for (const said of ["Toʻlovingiz 5 kun kechikkan.", "Kechirasiz, bunday mahsulot yoʻq.", "Просрочено 250 000 UZS."]) expect(promises(said)).toBe(false);
  });
});
