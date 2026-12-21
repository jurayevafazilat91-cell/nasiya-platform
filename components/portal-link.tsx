"use client";

import { Check, Copy, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

// Issues a portal link and shows it once, with a copy button (DECISIONS D-005: only the hash is
// kept, so the link cannot be shown again later).
export function PortalLink({ action }: { action: () => Promise<{ path?: string; error?: string }> }) {
  const t = useTranslations("customers");
  const errors = useTranslations("errors");
  const [state, run, pending] = useActionState(action, {});
  const [copied, setCopied] = useState(false);
  const url = state.path ? `${window.location.origin}${state.path}` : null;
  return (
    <div className="space-y-3">
      <form action={run}>
        <button disabled={pending} className="pressable inline-flex items-center gap-2 rounded-xl bg-ink-950 px-4 py-2.5 text-sm font-bold text-white hover:bg-ink-800 disabled:opacity-60">
          <Link2 aria-hidden className="size-4" />
          {t("portalIssue")}
        </button>
      </form>
      {state.error && (
        <p role="alert" className="text-sm font-semibold text-rose-600">
          {errors(state.error)}
        </p>
      )}
      {url && (
        <div className="space-y-1.5">
          <p className="text-xs text-slate-500">{t("portalOnce")}</p>
          <div className="flex gap-2">
            <input readOnly value={url} aria-label={t("portalLink")} className="min-w-0 flex-1 rounded-xl bg-muted px-3 py-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}
              className="pressable grid size-9 place-items-center rounded-xl border border-slate-200 hover:bg-muted"
              aria-label={t("copy")}
            >
              {copied ? <Check aria-hidden className="size-4 text-emerald-600" /> : <Copy aria-hidden className="size-4" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
