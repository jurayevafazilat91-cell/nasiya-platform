"use client";

import { ArrowLeftRight, Banknote, CreditCard, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Choice, Field, Form, Submit } from "@/components/form";
import { formatUzs } from "@/lib/money";
import type { FormState } from "@/lib/validation";
import { takePaymentAction } from "./agreements/actions";
import { Mark, type Row, StateBadge, useStateLabel } from "./due-state";

const METHODS = { cash: Banknote, card: CreditCard, transfer: ArrowLeftRight };

export type Ask = { row: Row; key: string }; // one key per opened form: a second tap on submit cannot record a second payment
export type Taken = { id: string; amount: bigint };

// Asks how a customer paid once their card is dropped on "recently paid". Closing it records nothing.
export function PayDialog({ slug, today, ask, onClose, onTaken }: { slug: string; today: string; ask?: Ask; onClose: () => void; onTaken: (ask: Ask, taken: Taken) => void }) {
  const t = useTranslations("overview");
  const a = useTranslations("agreements");
  const c = useTranslations("common");
  const labelOf = useStateLabel(today);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const sending = useRef(false); // what is sent cannot be called back, so the window stays until the answer
  const [shown, setShown] = useState(ask); // stays while the window fades out
  if (ask && ask !== shown) setShown(ask);
  const open = !!ask;
  useEffect(() => {
    if (!open) return dialog.current!.close();
    dialog.current!.showModal();
    title.current!.focus(); // a ring around the first method would look like an answer
  }, [open]);

  const take = async (ask: Ask, prev: FormState, data: FormData) => {
    sending.current = true;
    try {
      const done = await takePaymentAction(slug, ask.row.id, prev, data);
      if (!("id" in done)) return done;
      onTaken(ask, done);
      return {};
    } catch (e) {
      if (!(e instanceof TypeError)) throw e; // fetch: no connection
      return { error: "offline", values: Object.fromEntries(data) as Record<string, string> };
    } finally {
      sending.current = false;
    }
  };
  const close = () => sending.current || onClose();

  return (
    <dialog ref={dialog} aria-labelledby="pay-title" onCancel={(e) => sending.current && e.preventDefault()} onClose={() => open && onClose()} onClick={(e) => e.target === e.currentTarget && close()} className="sheet">
      {shown && (
        <div key={shown.key} className="p-5">
          <h2 ref={title} id="pay-title" tabIndex={-1} className="pr-10 text-lg leading-tight font-medium outline-none">
            {t("payAsk")}
          </h2>
          <div className="mt-4 mb-5 flex items-center gap-3 rounded-xl bg-inset p-3">
            <Mark name={shown.row.customerName} state={shown.row.main.state} className="size-10 text-sm" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] leading-tight font-semibold break-words">{shown.row.customerName}</p>
              <p className="mt-0.5 truncate text-xs text-dim">
                №{shown.row.number} · {shown.row.product}
              </p>
            </div>
            <StateBadge state={shown.row.main.state}>{labelOf(shown.row.main)}</StateBadge>
          </div>
          <Form action={(prev, data) => take(shown, prev, data)}>
            <input type="hidden" name="idempotencyKey" value={shown.key} />
            <input type="hidden" name="reference" value="" />
            <Choice name="method" label={a("method")} options={(["cash", "card", "transfer"] as const).map((m) => ({ value: m, label: c(`methods.${m}`), icon: METHODS[m] }))} />
            <Field name="amount" label={a("amount")} inputMode="numeric" defaultValue={formatUzs(shown.row.main.amount)} hint={t("payPart")} />
            <Field name="note" label={t("payNote")} />
            <Submit>{a("paySubmit")}</Submit>
          </Form>
        </div>
      )}
      <button type="button" onClick={close} aria-label={t("payClose")} className="press absolute top-3 right-3 grid size-10 place-items-center rounded-lg text-dim hover:bg-white/10 hover:text-white">
        <X aria-hidden className="size-4" />
      </button>
    </dialog>
  );
}
