"use server";

import { notFound } from "next/navigation";
import { isIsoDate } from "@/lib/dates";
import { requireMember } from "@/server/auth/session";
import { dueCalendar } from "@/server/services/reports";

// The days of the payment calendar that begin on `first`; the page itself brings only those around today.
export async function calendarAction(slug: string, first: string) {
  const actor = await requireMember(slug);
  if (!isIsoDate(first)) notFound();
  return (await dueCalendar(actor, first)).agreements;
}
