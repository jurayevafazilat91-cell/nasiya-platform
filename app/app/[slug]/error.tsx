"use client";

import { useTranslations } from "next-intl";

// Unexpected failures only; expected refusals come back to the form as messages. No error details
// are shown (they may contain internal data).
export default function StoreError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("common");
  return (
    <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-5">
      <p className="font-medium text-red-900">{t("errorTitle")}</p>
      <button onClick={() => retry()} className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm text-red-900">
        {t("retry")}
      </button>
    </div>
  );
}
