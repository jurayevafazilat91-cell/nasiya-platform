import { formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";

export type ReminderFacts = { amount: string; dueDate: string; number: string; store: string };

// What the seller sends to a customer who is not connected to the store's bot yet; `link` connects them.
export const inviteText = (store: string, link: string) =>
  `Assalomu alaykum! ${store}: toʻlov eslatmalarini olish va qarzingizni koʻrish uchun havolani oching va Start bosing. Havola 24 soat ishlaydi: ${link}`;

// What a reminder says, `days` after the due day (negative before it). The seller sees the same text before
// sending it as the customer gets.
// shortcut: Uzbek text only; customers have no language field yet. Never includes the name or
// other personal data beyond what the reminder needs.
export function reminderText(days: number, { amount, dueDate, number, store }: ReminderFacts) {
  const date = formatDate(dueDate);
  const sum = `${formatUzs(amount)} soʻm`;
  const tail = `Shartnoma №${number}. ${store}`;
  if (days > 0) return `${date} dagi ${sum} toʻlov kechikmoqda. Iltimos, toʻlovni amalga oshiring. ${tail}`;
  const when = days === 0 ? "bugun" : days === -1 ? `ertaga (${date})` : `${date} kuni`;
  return `Eslatma: ${when} ${sum} toʻlov muddati. ${tail}`;
}
