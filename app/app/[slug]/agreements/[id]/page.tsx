import { randomUUID } from "node:crypto";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AGREEMENT_TONE, EmptyRow, Uzs } from "@/components/data";
import { Field, Form, Select, Submit, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, InfoTile, table } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/dates";
import { found } from "@/server/actions";
import type { Permission } from "@/server/authz/permissions";
import { requireAny } from "@/server/auth/session";
import { AGREEMENT_READERS, getAgreement } from "@/server/services/agreements";
import { confirmAgreementAction, recordPaymentAction, setDisputedAction } from "../actions";

const ITEM_TONE = { paid: "green", partially_paid: "blue", overdue: "pink", due: "amber", upcoming: "gray" } as const;

export default async function AgreementPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireAny(slug, ...AGREEMENT_READERS);
  const [t, c, data] = await Promise.all([getTranslations("agreements"), getTranslations("common"), found(getAgreement(member, id))]);
  const { agreement: a } = data;
  const base = `/app/${slug}`;
  const can = (p: Permission) => member.permissions.has(p);
  const open = a.status === "active" || a.status === "disputed";
  // Suggested amount: what is overdue, else the next open item.
  const next = data.schedule.find((i) => i.paid < i.amount);
  const suggested = data.overdue > 0n ? data.overdue : next ? next.amount - next.paid : 0n;

  return (
    <>
      <PageHero
        title={t("number", { number: a.number })}
        breadcrumb={[{ href: `${base}/agreements`, label: t("title") }]}
        badge={
          <Badge tone={AGREEMENT_TONE[data.view]} dot>
            {t(`views.${data.view}`)}
          </Badge>
        }
        actions={
          <>
            <Link href={`${base}/agreements/${a.id}/contract`} className="pressable rounded-full bg-white px-4 py-2 text-sm font-bold text-ink-950 hover:bg-white/90">
              {t("contract")}
            </Link>
            <Link href={`${base}/sales/${a.saleId}`} className="pressable rounded-full bg-ink-800 px-4 py-2 text-sm font-bold text-white hover:bg-ink-700">
              {t("sale")}
            </Link>
          </>
        }
      />
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <dl className="grid gap-3 sm:grid-cols-4">
              <InfoTile label={t("customer")}>
                <Link href={`${base}/customers/${a.customerId}`} className="hover:underline">
                  {data.customerName}
                </Link>
              </InfoTile>
              <InfoTile label={t("total")}>
                <Uzs value={data.total} />
              </InfoTile>
              <InfoTile label={t("paid")}>
                <Uzs value={data.paid} />
              </InfoTile>
              <InfoTile label={t("remaining")}>
                <Uzs value={data.remaining} />
              </InfoTile>
              <InfoTile label={t("cashPrice")}>
                <Uzs value={a.cashPrice} />
              </InfoTile>
              <InfoTile label={t("markup")}>
                <Uzs value={a.markup} />
              </InfoTile>
              <InfoTile label={t("downPayment")}>
                <Uzs value={a.downPayment} />
              </InfoTile>
              <InfoTile label={t("overdue")}>{data.overdue > 0n ? <Uzs value={data.overdue} /> : "—"}</InfoTile>
            </dl>
            {a.warnings.length > 0 && (
              <div role="note" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <p className="font-bold">{t("pq294Title")}</p>
                <ul className="mt-1 list-disc pl-5">
                  {a.warnings.map((w) => (
                    <li key={w}>{t(`pq294.${w}`)}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title={t("schedule")} subtitle={t("scheduleLead", { count: a.installmentsCount })} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>#</th>
                    <th className={table.th}>{t("dueDate")}</th>
                    <th className={`${table.th} text-right`}>{t("amount")}</th>
                    <th className={`${table.th} text-right`}>{t("paid")}</th>
                    <th className={table.th}>{t("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.schedule.map((i) => (
                    <tr key={i.id} className={table.row}>
                      <td className={`${table.td} tabular-nums`}>{i.seq === 0 ? t("down") : i.seq}</td>
                      <td className={`${table.td} whitespace-nowrap`}>{formatDate(i.dueDate)}</td>
                      <td className={`${table.td} text-right`}>
                        <Uzs value={i.amount} strong />
                      </td>
                      <td className={`${table.td} text-right`}>{i.paid > 0n ? <Uzs value={i.paid} /> : "—"}</td>
                      <td className={table.td}>
                        <Badge tone={ITEM_TONE[i.status]} dot>
                          {t(`itemStatus.${i.status}`)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("payments")} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>№</th>
                    <th className={table.th}>{t("date")}</th>
                    <th className={table.th}>{t("method")}</th>
                    <th className={table.th}>{t("cashier")}</th>
                    <th className={`${table.th} text-right`}>{t("amount")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.payments.length === 0 && <EmptyRow colSpan={5}>{t("noPayments")}</EmptyRow>}
                  {data.payments.map((p) => (
                    <tr key={p.id} className={table.row}>
                      <td className={table.td}>
                        <Link href={`${base}/payments/${p.id}`} className="mr-2 font-bold hover:underline">
                          №{p.number}
                        </Link>
                        {p.reversed && <Badge tone="gray">{t("reversed")}</Badge>}
                      </td>
                      <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(p.receivedAt)}</td>
                      <td className={table.td}>{c(`methods.${p.method}`)}</td>
                      <td className={table.td}>{p.cashierName}</td>
                      <td className={`${table.td} text-right ${p.reversed ? "text-slate-400 line-through" : ""}`}>
                        <Uzs value={p.amount} strong />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          {a.status === "pending" && can("agreement.confirm") && (
            <Card className="border border-brand-200">
              <CardHeader title={t("confirm")} subtitle={t("confirmLead")} />
              <Form action={confirmAgreementAction.bind(null, slug, a.id)}>
                {a.warnings.length > 0 && <Toggle name="warningsExplained" label={t("warningsExplained")} />}
                <Submit>{t("confirmSubmit")}</Submit>
              </Form>
            </Card>
          )}
          {open && can("payment.record") && data.remaining > 0n && (
            <Card>
              <CardHeader title={t("pay")} subtitle={t("payLead")} />
              <Form action={recordPaymentAction.bind(null, slug, a.id)}>
                <input type="hidden" name="idempotencyKey" value={randomUUID()} />
                <Field name="amount" label={t("amount")} inputMode="numeric" defaultValue={suggested.toString()} />
                <Select name="method" label={t("method")} options={["cash", "card", "transfer", "credit"].map((m) => ({ value: m, label: c(`methods.${m}`) }))} />
                <Field name="reference" label={t("reference")} hint={t("referenceHint")} />
                <Field name="note" label={t("note")} />
                <Submit>{t("paySubmit")}</Submit>
              </Form>
            </Card>
          )}
          {open && can("agreement.cancel") && (
            <Card>
              <CardHeader title={t("dispute")} subtitle={t("disputeLead")} />
              <Form action={setDisputedAction.bind(null, slug, a.id, a.status === "active")}>
                <Submit compact>{a.status === "active" ? t("disputeMark") : t("disputeClear")}</Submit>
              </Form>
            </Card>
          )}
          <Card>
            <CardHeader title={t("terms")} />
            <dl className="space-y-1.5 text-sm">
              {(
                [
                  [t("count"), a.installmentsCount],
                  [t("firstDue"), formatDate(a.firstDueDate)],
                  [t("branch"), data.branchName],
                  [t("createdBy"), data.creatorName ?? "—"],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">{t("hash")}</dt>
                <dd className="truncate font-mono text-xs" title={a.termsHash}>
                  {a.termsHash.slice(0, 16)}…
                </dd>
              </div>
            </dl>
            <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
              {data.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>
                    {l.name} {l.variant} {l.imei && <span className="font-mono text-xs text-slate-500">{l.imei}</span>}
                  </span>
                  <Uzs value={l.lineTotal} />
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
