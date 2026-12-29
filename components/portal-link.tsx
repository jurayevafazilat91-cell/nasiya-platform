"use client";

import { Check, Copy, Link2, Send } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

// Issues a link to the portal or to the store's bot and shows it once, with a copy button (DECISIONS D-005:
// only the hash is kept, so the link cannot be shown again later).
export function PortalLink({ action, kind = "portal" }: { action: () => Promise<{ path?: string; error?: string }>; kind?: "portal" | "telegram" }) {
  const t = useTranslations("customers");
  const errors = useTranslations("errors");
  const [state, run, pending] = useActionState(
    () =>
      action().catch((e): Awaited<ReturnType<typeof action>> => {
        unstable_rethrow(e);
        return { error: "noAnswer" };
      }),
    {},
  );
  const [copied, setCopied] = useState(false);
  const url = state.path ? new URL(state.path, window.location.origin).href : null;
  return (
    <div className="space-y-3">
      <form action={run}>
        <button disabled={pending} className="btn-violet">
          <Link2 aria-hidden className="size-4" />
          {t(`${kind}Issue`)}
        </button>
      </form>
      {state.error && (
        <p role="alert" className="text-sm font-medium text-down">
          {errors(state.error)}
        </p>
      )}
      {url && (
        <div className="appear space-y-1.5">
          <p className="text-xs text-dim">{t(`${kind}Once`)}</p>
          <div className="flex gap-2">
            <input readOnly value={url} aria-label={t(`${kind}Link`)} className="min-w-0 flex-1 rounded-xl bg-inset px-3 py-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}
              className="btn size-9 p-0"
              aria-label={t("copy")}
            >
              {copied ? <Check aria-hidden className="pop-icon size-4 text-up" /> : <Copy aria-hidden className="size-4" />}
            </button>
          </div>
          {kind === "telegram" && (
            <a href={url} target="_blank" rel="noreferrer" className="btn">
              <Send aria-hidden className="size-4" />
              {t("telegramOpen")}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
