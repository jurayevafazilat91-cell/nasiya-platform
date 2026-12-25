"use client";

import { Phone } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Uzs } from "@/components/data";
import { Field, Form, Select, Submit } from "@/components/form";
import { EASE_OUT } from "@/components/motion";
import { Badge } from "@/components/ui";
import { formatUzs } from "@/lib/money";
import type { DueItem } from "@/server/services/reports";
import { recordPaymentAction } from "./agreements/actions";

type Row = Pick<DueItem, "id" | "number" | "disputed" | "customerName" | "phone" | "amount" | "days"> & { phoneText: string; paid?: boolean };

// How a payment stands today, in words and as the badge's colour.
export function useDueLabel() {
  const t = useTranslations("overview");
  const a = useTranslations("agreements");
  return ({ days, paid }: Pick<Row, "days" | "paid">) => {
    if (paid) return { tone: "green", text: a("itemStatus.paid") } as const;
    if (days > 0) return { tone: "pink", text: t("late", { days }) } as const;
    return { tone: days === 0 ? "amber" : "gray", text: t(days === 0 ? "today" : days === -1 ? "tomorrow" : "inDays", { days: -days }) } as const;
  };
}

// Who has to pay, longest overdue first. "Payment" opens the form in the row with the amount due
// filled in; the receipt follows (USER_FLOWS 7).
export function DueList({ slug, items }: { slug: string; items: Row[] }) {
  const t = useTranslations("overview");
  const a = useTranslations("agreements");
  const c = useTranslations("common");
  const labelOf = useDueLabel();
  // One key per opened form: a second tap on submit cannot record a second payment.
  const [open, setOpen] = useState<{ id: string; key: string } | null>(null);

  return (
    <ul className="divide-y divide-line">
      {items.map((i) => {
        const isOpen = open?.id === i.id;
        const label = labelOf(i);
        return (
          <li key={i.id} className="py-1 first:pt-0 last:pb-0">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_auto_auto]">
              <span className="min-w-0 leading-tight">
                <Link href={`/app/${slug}/agreements/${i.id}`} className="-mt-2 block truncate rounded pt-2 text-[15px] font-medium hover:underline">
                  {i.customerName}
                </Link>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-dim">
                  <a href={`tel:+${i.phone}`} className="-mt-0.5 -mb-2.5 inline-flex items-center gap-1.5 rounded pt-0.5 pb-2.5 whitespace-nowrap tabular-nums transition-colors hover:text-white">
                    <Phone aria-hidden className="size-3" />
                    {i.phoneText}
                  </a>
                  <span>№{i.number}</span>
                </span>
              </span>
              <span className="flex flex-wrap justify-end gap-1.5 sm:order-none sm:justify-start max-sm:order-3 max-sm:justify-start">
                <Badge tone={label.tone}>{label.text}</Badge>
                {i.disputed && <Badge tone="amber">{a("views.disputed")}</Badge>}
              </span>
              <span className="text-right text-[15px] max-sm:order-2">
                <Uzs value={i.amount} strong />
              </span>
              {!i.paid && (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? t("payClose") : t("pay")}: ${i.customerName}, №${i.number}`}
                  onClick={() => setOpen(isOpen ? null : { id: i.id, key: crypto.randomUUID() })}
                  className="btn min-h-10 min-w-24 max-sm:order-4 max-sm:justify-self-end"
                >
                  {isOpen ? t("payClose") : t("pay")}
                </button>
              )}
            </div>
            {/* Height follows the current frame, so closing halfway through opening just turns back. */}
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  key={open.key}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="overflow-hidden"
                >
                  <div className="mb-2 rounded-xl bg-inset p-4">
                    <Form action={recordPaymentAction.bind(null, slug, i.id)} className="space-y-4">
                      <input type="hidden" name="idempotencyKey" value={open.key} />
                      <input type="hidden" name="reference" value="" />
                      <input type="hidden" name="note" value="" />
                      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                        <Field name="amount" label={a("amount")} inputMode="numeric" defaultValue={formatUzs(i.amount)} />
                        <Select name="method" label={a("method")} options={["cash", "card", "transfer"].map((m) => ({ value: m, label: c(`methods.${m}`) }))} />
                      </div>
                      <Submit>{a("paySubmit")}</Submit>
                    </Form>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}
