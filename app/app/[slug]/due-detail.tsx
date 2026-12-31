"use client";

import { BellRing, Banknote, Check, Copy, MessageSquareText, Phone } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Field, Form, Select, Submit } from "@/components/form";
import { EASE_OUT } from "@/components/motion";
import { Badge } from "@/components/ui";
import { daysBetween, formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { reminderText } from "@/lib/reminder";
import { recordPaymentAction, remindAction } from "./agreements/actions";
import { ReceiptPhoto } from "./receipt-photo";
import { type Bar, Mark, type Row, StateBadge, useStateLabel } from "./due-state";

// The payment that is picked in the calendar or the list: whom to call, how much, and the two things to do
// about it. A payment ends with its receipt (USER_FLOWS 7).
export function DueDetail({ slug, store, card, today, row, bar }: { slug: string; store: string; card: string; today: string; row: Row; bar: Bar }) {
  const t = useTranslations("overview");
  const a = useTranslations("agreements");
  const c = useTranslations("common");
  const labelOf = useStateLabel(today);
  // One key per opened form: a second tap on submit cannot record a second payment.
  const [open, setOpen] = useState<{ what: "pay" | "remind"; key: string } | null>(null);
  // What the customer has to pay first, whichever instalment was pressed (reminders.ts remind says the same).
  const next = row.payments.find((p) => !p.paidOn);
  const toggle = (what: "pay" | "remind") => setOpen(open?.what === what ? null : { what, key: crypto.randomUUID() });

  return (
    <>
      {/* A phone keeps the sum beside the name and the actions in one row: the panel covers little of the list.
          The top right corner is left to the close button (due-views.tsx). */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 sm:flex sm:flex-wrap">
        <Mark name={row.customerName} state={bar.state} className="size-10 text-sm sm:size-11 sm:text-base" />
        <div className="min-w-0 sm:flex-1 sm:pr-8">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={`/app/${slug}/agreements/${row.id}`} className="rounded text-[15px] leading-tight font-semibold break-words hover:underline max-sm:line-clamp-2">
              {row.customerName}
            </Link>
            <StateBadge state={bar.state}>{labelOf(bar)}</StateBadge>
            {row.disputed && <Badge tone="amber">{a("views.disputed")}</Badge>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-dim tabular-nums">
            <a href={`tel:+${row.phone}`} className="inline-flex items-center gap-1.5 rounded whitespace-nowrap transition-colors hover:text-white max-sm:hidden">
              <Phone aria-hidden className="size-3" />
              {row.phoneText}
            </a>
            <span className="flex max-w-full min-w-0 gap-1">
              <span className="truncate">
                №{row.number} · {row.product}
              </span>
              <span className="shrink-0">
                ({bar.seq}/{row.count})
              </span>
            </span>
            <span className="whitespace-nowrap max-sm:hidden">{bar.paidOn ? t("paidOn", { date: formatDate(bar.paidOn) }) : t("dueOn", { date: formatDate(bar.dueDate) })}</span>
          </div>
        </div>
        <div className="max-sm:contents sm:flex sm:basis-full sm:flex-wrap sm:items-center sm:justify-end sm:gap-x-3 sm:gap-y-2.5">
          <div className="text-right leading-tight max-sm:self-end max-sm:pt-8">
            <span className="block text-[11px] text-dim max-sm:sr-only">{t(bar.paidOn ? "amountPaid" : "amountDue")}</span>
            <span className="font-medium whitespace-nowrap tabular-nums sm:text-lg">
              {formatUzs(bar.amount)} <span className="text-[0.7em]">UZS</span>
            </span>
          </div>
          <div className="flex gap-2 max-sm:col-span-3">
            <a href={`tel:+${row.phone}`} className={`btn min-h-10 max-sm:min-h-11 ${bar.paidOn ? "max-sm:flex-1" : "max-sm:w-12 max-sm:px-0"}`}>
              <Phone aria-hidden className="size-4" />
              <span className={bar.paidOn ? "" : "max-sm:sr-only"}>{t("call")}</span>
            </a>
            {!bar.paidOn && (
              <>
                <button type="button" aria-expanded={open?.what === "remind"} onClick={() => toggle("remind")} className="btn min-h-10 aria-expanded:brightness-140 max-sm:min-h-11 max-sm:w-12 max-sm:px-0">
                  <BellRing aria-hidden className="size-4" />
                  <span className="max-sm:sr-only">{t("remind")}</span>
                </button>
                <button type="button" aria-expanded={open?.what === "pay"} onClick={() => toggle("pay")} className="btn-violet min-h-10 rounded-[10px] px-4 py-2 max-sm:flex-1">
                  <Banknote aria-hidden className="size-4" />
                  {t(open?.what === "pay" ? "payClose" : "takePayment")}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Height follows the current frame, so closing halfway through opening just turns back. */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key={open.what} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: EASE_OUT }} className="overflow-hidden">
            <div className="mt-3 rounded-xl bg-inset p-4">
              {open.what === "remind" ? (
                next && <Reminder slug={slug} id={row.id} phone={row.phone} telegram={row.telegram} text={reminderText(daysBetween(next.dueDate, today), { amount: String(next.amount), dueDate: next.dueDate, number: String(row.number), store }, card)} />
              ) : (
                <Form action={recordPaymentAction.bind(null, slug, row.id)} className="space-y-4">
                  <input type="hidden" name="idempotencyKey" value={open.key} />
                  <input type="hidden" name="reference" value="" />
                  <input type="hidden" name="note" value="" />
                  <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                    <Field name="amount" label={a("amount")} inputMode="numeric" defaultValue={formatUzs(bar.amount)} />
                    <Select name="method" label={a("method")} options={["cash", "card", "transfer"].map((m) => ({ value: m, label: c(`methods.${m}`) }))} />
                  </div>
                  <ReceiptPhoto slug={slug} />
                  <Submit>{a("paySubmit")}</Submit>
                </Form>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// The text first, then the ways to send it: the store's bot when the customer is connected, otherwise the
// seller's own phone.
export function Reminder({ slug, id, phone, telegram, text }: { slug: string; id: string; phone: string; telegram: boolean; text: string }) {
  const t = useTranslations("overview");
  return (
    <div className="space-y-3">
      <p className="text-sm text-pretty whitespace-pre-line">{text}</p>
      {telegram ? (
        <Form action={remindAction.bind(null, slug, id)} className="space-y-3">
          <Submit>{t("remindTelegram")}</Submit>
        </Form>
      ) : (
        <p className="text-xs text-dim text-pretty">{t("remindManual")}</p>
      )}
      <ByHand phone={phone} text={text} />
    </div>
  );
}

// The seller sends the text: from their own SMS app, or copied into any other.
export function ByHand({ phone, text }: { phone: string; text: string }) {
  const t = useTranslations("overview");
  const customers = useTranslations("customers");
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`sms:+${phone}?&body=${encodeURIComponent(text)}`} className="btn min-h-10">
        <MessageSquareText aria-hidden className="size-4" />
        {t("remindSms")}
      </a>
      <button type="button" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))} className="btn min-h-10">
        {copied ? <Check aria-hidden className="pop-icon size-4 text-up" /> : <Copy aria-hidden className="size-4" />}
        {customers("copy")}
      </button>
    </div>
  );
}
