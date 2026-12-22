"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

// Unexpected failures only; expected refusals come back to the form as messages. No error details
// are shown (they may contain internal data).
export default function StoreError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("common");
  return (
      <div role="alert" className="card mx-auto mt-4 flex max-w-lg flex-col items-center gap-4 p-8 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-down/10 text-down">
          <TriangleAlert aria-hidden className="size-6" />
        </span>
        <p className="font-medium">{t("errorTitle")}</p>
        <button
          onClick={() => retry()}
          className="btn"
        >
          <RotateCcw aria-hidden className="size-4" />
          {t("retry")}
        </button>
      </div>
  );
}
