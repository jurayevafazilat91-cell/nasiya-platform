import { calendarRows, DUE_BACK, type DueState } from "@/lib/dashboard";
import { addDays, daysBetween } from "@/lib/dates";
import { sum } from "@/lib/money";
import { reminderText } from "@/lib/reminder";

type Agreement = {
  id: string;
  number: number;
  disputed: boolean;
  customerId: string;
  customerName: string;
  phone: string;
  payments: { seq: number; dueDate: string; amount: bigint; paidOn: string | null }[];
};

const FIRST = 3;
const BIGGEST = 5;

// What the assistant knows: the open rows of "who has to pay" on the start page, so both always show the same
// sums, each with the reminder the seller can send.
export function assistantFacts(agreements: Agreement[], today: string, store: string) {
  const rows = calendarRows(agreements, addDays(today, -DUE_BACK), today)
    .filter((r) => r.main.state !== "paid")
    .map(({ id, number, disputed, customerId, customerName, phone, main }) => ({
      ...main,
      id,
      number,
      disputed,
      customerId,
      customerName,
      phone,
      text: reminderText(daysBetween(main.dueDate, today), { amount: String(main.amount), dueDate: main.dueDate, number: String(number), store }),
    }));
  const of = (state: DueState) => {
    const mine = rows.filter((r) => r.state === state);
    return { rows: mine, total: sum(mine.map((r) => r.amount)), customers: new Set(mine.map((r) => r.customerId)).size };
  };
  const [overdue, due, upcoming] = [of("overdue"), of("due"), of("upcoming")];
  return {
    today,
    overdue,
    due,
    upcoming,
    // Today's customers, with one place kept for the longest overdue.
    first: [...due.rows.slice(0, overdue.rows.length ? FIRST - 1 : FIRST), ...overdue.rows].slice(0, FIRST),
    biggest: [...rows].sort((a, b) => (a.amount < b.amount ? 1 : a.amount > b.amount ? -1 : 0)).slice(0, BIGGEST),
  };
}
export type Facts = ReturnType<typeof assistantFacts>;
export type FactRow = Facts["first"][number];
