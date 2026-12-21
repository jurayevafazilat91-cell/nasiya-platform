import { ShieldAlert, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyRow } from "@/components/data";
import { PageHero } from "@/components/page-hero";
import { Card, table } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { requirePermission } from "@/server/auth/session";
import { auditTrail } from "@/server/services/settings";

// The audit log (PRD K-3), owner only, with the hash-chain check on top.
export default async function AuditPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ action?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const member = await requirePermission(slug, "audit.view");
  const action = typeof sp.action === "string" && /^[a-z_.]{1,60}$/.test(sp.action) ? sp.action : undefined;
  const [t, c, data] = await Promise.all([getTranslations("audit"), getTranslations("common"), auditTrail(member, { action })]);
  const intact = data.chain.broken === 0;

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")}>
        <form className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="audit-action">
            {t("action")}
          </label>
          <select id="audit-action" name="action" defaultValue={action ?? ""} className="rounded-xl border border-white/10 bg-ink-800 px-3 py-2 text-sm text-white">
            <option value="">{c("all")}</option>
            {data.actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button className="pressable rounded-xl bg-white px-4 py-2 text-sm font-bold text-ink-950 hover:bg-white/90">{c("apply")}</button>
        </form>
      </PageHero>
      <div role="status" className={`mt-4 flex items-center gap-3 rounded-2xl px-5 py-4 text-sm font-semibold ${intact ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
        {intact ? <ShieldCheck aria-hidden className="size-5" /> : <ShieldAlert aria-hidden className="size-5" />}
        {intact ? t("chainOk", { count: data.chain.checked }) : t("chainBroken", { count: data.chain.broken })}
      </div>
      <Card className="mt-4">
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>#</th>
                <th className={table.th}>{t("time")}</th>
                <th className={table.th}>{t("actor")}</th>
                <th className={table.th}>{t("action")}</th>
                <th className={table.th}>{t("object")}</th>
                <th className={table.th}>{t("details")}</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && <EmptyRow colSpan={6}>{t("empty")}</EmptyRow>}
              {data.rows.map((r) => (
                <tr key={r.id} className={table.row}>
                  <td className={`${table.td} tabular-nums text-slate-500`}>{r.seq}</td>
                  <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(r.createdAt)}</td>
                  <td className={table.td}>{r.actorName ?? t(`actorKinds.${r.actorKind}`)}</td>
                  <td className={`${table.td} font-mono text-xs`}>{r.action}</td>
                  <td className={`${table.td} text-xs`}>
                    {r.objectType}
                    {r.objectId && <span className="block truncate font-mono text-slate-500">{r.objectId.slice(0, 8)}</span>}
                  </td>
                  <td className={`${table.td} max-w-md`}>
                    {r.diff ? <code className="line-clamp-2 break-all text-xs text-slate-600">{JSON.stringify(r.diff)}</code> : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
