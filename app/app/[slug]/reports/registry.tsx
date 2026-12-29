import { getTranslations } from "next-intl/server";
import { Card, CardHeader } from "@/components/ui";
import { formatDate, formatRange } from "@/lib/dates";
import { REGISTRY } from "@/lib/installments";
import { formatUzs, percent } from "@/lib/money";
import type { quarterReport } from "@/server/services/reports";
import { Meter } from "./parts";

const COLOR = { ok: "bg-brand-500", near: "bg-today", over: "bg-down" };
const NOTICE = { near: "bg-warn/10 text-warn", over: "bg-down/10 text-down" };

// How near this quarter and the last one are to the thresholds of PQ-294 3(к). Always these two, whatever period
// the page shows. Shares are rounded down, so 50% is never shown before it is reached.
export async function Registry({ quarters }: { quarters: Awaited<ReturnType<typeof quarterReport>> }) {
  const t = await getTranslations("reports");
  const [now, last] = quarters;
  const rows = [
    { label: t("turnover"), value: `${formatUzs(now.turnover)} UZS`, limit: t("turnoverLimit", { sum: formatUzs(REGISTRY.turnover) }), part: now.turnover, whole: REGISTRY.turnover },
    { label: t("installmentShare"), value: `${percent(now.installment, now.turnover)}%`, limit: t("shareLimit", { percent: String(REGISTRY.sharePercent) }), part: now.installment * 100n, whole: now.turnover * REGISTRY.sharePercent },
  ];
  return (
    <Card>
      <CardHeader title={t("registry")} subtitle={t("registryLead", { range: formatRange(now.from, now.to) })} />
      {quarters.map(
        (q) =>
          q.notice !== "ok" && (
            <p key={q.from} className={`mb-3 rounded-xl px-3.5 py-2.5 text-xs text-pretty ${NOTICE[q.notice]}`}>
              {t(`registryNotice.${q.notice}`, { range: formatRange(q.from, q.to), date: formatDate(q.applyBy) })}
            </p>
          ),
      )}
      <dl className="space-y-3">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-dim">
              {r.label}
              <span>{r.limit}</span>
            </dt>
            <dd className="mt-1 text-sm font-medium tabular-nums">
              {r.value}
              {r.part > 0n && <Meter value={r.part} whole={r.whole} color={COLOR[now.notice]} />}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 border-t border-line pt-3 text-xs text-dim tabular-nums">{t("lastQuarter", { range: formatRange(last.from, last.to), sum: formatUzs(last.turnover), percent: percent(last.installment, last.turnover) })}</p>
      <p className="mt-2 text-xs text-dim text-pretty">{t("registryNote")}</p>
    </Card>
  );
}
