"use client";

import { BellRing, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Reminder } from "../due-detail";

// "Eslatma" of a late agreement: the text first, then the ways to send it, as on the start page.
export function Remind({ name, number, ...reminder }: { slug: string; id: string; name: string; number: number; phone: string; telegram: boolean; text: string }) {
  const t = useTranslations("overview");
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false); // fifty rows: only the one that is pressed gets a form
  const close = () => dialog.current!.close();
  return (
    <>
      <button
        type="button"
        aria-label={`${t("remind")}: ${name}, №${number}`}
        onClick={() => {
          setOpened(true);
          dialog.current!.showModal();
        }}
        className="btn rounded-full px-3 py-1.5 text-xs max-sm:size-10 max-sm:p-0"
      >
        <BellRing aria-hidden className="size-3.5" />
        <span className="max-sm:hidden">{t("remind")}</span>
      </button>
      <dialog ref={dialog} aria-labelledby={title} onClick={(e) => e.target === e.currentTarget && close()} className="sheet text-left">
        <div className="p-5">
          <h2 id={title} className="pr-10 text-lg leading-tight font-medium">
            {t("remind")}
          </h2>
          <p className="mt-1 mb-4 pr-10 text-sm text-dim">
            {name} · №{number}
          </p>
          {opened && <Reminder {...reminder} />}
        </div>
        <button type="button" onClick={close} aria-label={t("payClose")} className="press absolute top-3 right-3 grid size-10 place-items-center rounded-lg text-dim hover:bg-white/10 hover:text-white">
          <X aria-hidden className="size-4" />
        </button>
      </dialog>
    </>
  );
}
