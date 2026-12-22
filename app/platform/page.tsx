import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PublicShell, Uzs } from "@/components/data";
import { Field, Form, Select, Submit, Toggle } from "@/components/form";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { TopBar } from "@/components/top-bar";
import { businessDate, formatDate } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { getBhm, isPlatformAdmin, listPlans, listTenants } from "@/server/services/platform";
import { setBhmAction, setSubscriptionAction, setTenantStatusAction, updatePlanAction } from "./actions";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const STATUSES = ["trial", "active", "past_due", "cancelled"] as const;

// Platform admin (PRD P-1…P-3): stores, their plan and status, the plan catalogue and the BHM.
// Only addresses in PLATFORM_ADMIN_EMAILS get here (D-024); everyone else sees a 404.
export default async function PlatformPage() {
  const user = await requireUser();
  if (!isPlatformAdmin(user)) notFound();
  const [t, plan, tenants, plans, bhm] = await Promise.all([getTranslations("platform"), getTranslations("plan"), listTenants(), listPlans(), getBhm()]);
  const planOptions = plans.map((p) => ({ value: p.key, label: p.name }));

  return (
    <PublicShell header={<TopBar />} kicker="Nasiya" title={t("title")} lead={t("lead", { count: tenants.length })}>
      <Card>
        <CardHeader title={t("tenants")} />
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>{t("store")}</th>
                <th className={table.th}>{t("usage")}</th>
                <th className={table.th}>{t("subscription")}</th>
                <th className={table.th}>{t("status")}</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((x) => (
                <tr key={x.id} className={`${table.row} align-top`}>
                  <td className={table.td}>
                    <span className="font-medium">{x.name}</span>
                    <span className="block font-mono text-xs text-dim">/{x.slug}</span>
                    <span className="block text-xs text-dim">{formatDate(businessDate(x.createdAt))}</span>
                  </td>
                  <td className={`${table.td} text-xs`}>
                    {(["branches", "staff", "products"] as const).map((k) => (
                      <span key={k} className="block">
                        {plan(`kinds.${k}`)}: {x.usage[k]}
                        {x.plan.limits?.[k] != null && ` / ${x.plan.limits[k]}`}
                      </span>
                    ))}
                  </td>
                  <td className={table.td}>
                    <details>
                      <summary className="cursor-pointer text-sm font-medium">
                        {x.plan.name} · {plan(`statuses.${x.plan.status}`)}
                      </summary>
                      <Form action={setSubscriptionAction.bind(null, x.id)} className="mt-2 w-56 space-y-2">
                        <Select name="planKey" label={t("plan")} options={planOptions} defaultValue={x.plan.key} />
                        <Select name="status" label={t("subStatus")} options={STATUSES.map((s) => ({ value: s, label: plan(`statuses.${s}`) }))} defaultValue={x.subscription?.status ?? "active"} />
                        <Field name="periodEnd" label={t("periodEnd")} type="date" defaultValue={x.subscription?.currentPeriodEnd ?? ""} />
                        <Submit compact>{t("save")}</Submit>
                      </Form>
                    </details>
                  </td>
                  <td className={table.td}>
                    <Badge tone={x.status === "active" ? "green" : "pink"} dot>
                      {t(`tenantStatus.${x.status}`)}
                    </Badge>
                    <Form action={setTenantStatusAction.bind(null, x.id, x.status === "active" ? "suspended" : "active")} className="mt-2">
                      <Submit compact>{x.status === "active" ? t("suspend") : t("activate")}</Submit>
                    </Form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader title={t("plans")} subtitle={t("plansLead")} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {plans.map((p) => (
            <Form key={p.key} action={updatePlanAction.bind(null, p.key)} className="space-y-2 rounded-xl border border-line p-3">
              <p className="font-mono text-xs text-dim">{p.key}</p>
              <Field name="planName" label={t("planName")} defaultValue={p.name} />
              <Field name="maxBranches" label={plan("kinds.branches")} inputMode="numeric" defaultValue={p.limits.branches?.toString() ?? ""} hint={t("emptyUnlimited")} />
              <Field name="maxStaff" label={plan("kinds.staff")} inputMode="numeric" defaultValue={p.limits.staff?.toString() ?? ""} />
              <Field name="maxProducts" label={plan("kinds.products")} inputMode="numeric" defaultValue={p.limits.products?.toString() ?? ""} />
              <Field name="priceUzs" label={t("price")} inputMode="numeric" defaultValue={p.priceUzs?.toString() ?? ""} />
              <Toggle name="isPublic" label={t("isPublic")} defaultChecked={p.isPublic} />
              <Submit compact>{t("save")}</Submit>
            </Form>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title={t("bhm")} subtitle={bhm?.effectiveFrom ? t("bhmCurrent", { date: formatDate(bhm.effectiveFrom) }) : t("bhmNone")} />
        {bhm && (
          <p className="mb-3 text-2xl font-medium">
            <Uzs value={bhm.value} />
          </p>
        )}
        <Form action={setBhmAction} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field name="bhm" label={t("bhmValue")} inputMode="numeric" />
          <Field name="effectiveFrom" label={t("effectiveFrom")} type="date" />
          <Submit>{t("save")}</Submit>
        </Form>
      </Card>
    </PublicShell>
  );
}
