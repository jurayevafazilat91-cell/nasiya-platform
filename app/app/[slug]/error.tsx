"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

// Unexpected failures only; expected refusals come back to the form as messages. No error details
// are shown (they may contain internal data). Closes the dark panel the layout's TopBar opened.
export default function StoreError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("common");
  return (
    <>
      <div className="h-8 rounded-b-3xl bg-ink-950" />
      <div role="alert" className="mx-auto mt-4 flex max-w-lg flex-col items-center gap-4 rounded-2xl bg-white p-8 text-center shadow-card">
        <span className="grid size-12 place-items-center rounded-full bg-rose-50 text-rose-600">
          <TriangleAlert aria-hidden className="size-6" />
        </span>
        <p className="font-bold">{t("errorTitle")}</p>
        <button
          onClick={() => retry()}
          className="pressable inline-flex items-center gap-2 rounded-xl bg-ink-950 px-4 py-2.5 text-sm font-bold text-white hover:bg-ink-800"
        >
          <RotateCcw aria-hidden className="size-4" />
          {t("retry")}
        </button>
      </div>
    </>
  );
}
