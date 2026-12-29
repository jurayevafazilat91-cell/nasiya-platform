import { randomUUID } from "node:crypto";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AGREEMENT_TONE, EmptyRow, Uzs } from "@/components/data";
import { Field, Form, Select, Submit, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, InfoTile, table } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { titled } from "@/lib/title";
import { found } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { getAgreement } from "@/server/services/agreements";
import { ReceiptPhoto } from "../../receipt-photo";
import { confirmAgreementAction, recordPaymentAction, setDisputedAction } from "../actions";

export const generateMetadata = titled("agreements.title");

const ITEM_TONE = { paid: "green", partially_paid: "blue", overdue: "pink", due: "amber", upcoming: "gray" } as const;

export default async function AgreementPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireMember(slug);
  const [t, c, data] = await Promise.all([getTranslations("agreements"), getTranslations("common"), found(getAgreement(member, id))]);
  const { agreement: a } = data;
  const base = `/app/${slug}`;
  const open = a.status === "active" || a.status === "disputed";
  // Suggested amount: what is overdue, else the next open item.
  const next = data.schedule.find((i) => i.paid < i.amount);
  const suggested = data.overdue > 0n ? data.overdue : next ? next.amount - next.paid : 0n;

  return (
    <>
      <PageHero
        title={t("number", { number: a.number })}
        breadcrumb={[{ href: `${base}/customers/${a.customerId}`, label: data.customerName }]}
        badge={
          <Badge tone={AGREEMENT_TONE[data.view]} dot>
            {t(`views.${data.view}`)}
          </Badge>
        }
        actions={
          <>
            <Link href={`${base}/agreements/${a.id}/contract`} className="btn-violet">
              {t("contract")}
            </Link>
            <Link href={`${base}/sales/${a.saleId}`} className="btn">
              {t("sale")}
            </Link>
          </>
        }
      />
      <div className="mt-4 grid grid-cols-1 gap-4 wide:grid-cols-3">
        <div className="space-y-4 wide:col-span-2">
          <Card>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
              <div role="note" className="mt-4 rounded-xl bg-warn/10 px-4 py-3 text-sm text-warn">
                <p className="font-medium">{t("pq294Title")}</p>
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
            <div tabIndex={0} role="region" aria-label={t("schedule")} className={table.wrap}>
              <table className={`${table.table} min-w-0! max-sm:[&_:is(td,th)]:px-2 max-[379px]:text-xs max-[379px]:[&_:is(td,th)]:px-1!`}>
                <thead>
                  <tr>
                    <th className={table.th}>#</th>
                    <th className={table.th}>{t("dueDate")}</th>
                    <th className={`${table.th} text-right`}>{t("amount")}</th>
                    <th className={`${table.th} hidden text-right mid:table-cell`}>{t("paid")}</th>
                    <th className={`${table.th} hidden mid:table-cell`}>{t("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.schedule.map((i) => {
                    const status = (
                      <Badge tone={ITEM_TONE[i.status]} dot>
                        {t(`itemStatus.${i.status}`)}
                      </Badge>
                    );
                    return (
                      <tr key={i.id} className={table.row}>
                        <td className={`${table.td} tabular-nums`}>{i.seq === 0 ? t("down") : i.seq}</td>
                        <td className={`${table.td} whitespace-nowrap`}>
                          {formatDate(i.dueDate)}
                          <span className="mt-1.5 block mid:hidden">{status}</span>
                        </td>
                        <td className={`${table.td} text-right`}>
                          <Uzs value={i.amount} strong />
                          {i.paid > 0n && i.paid < i.amount && (
                            <span className="block text-xs text-dim mid:hidden">
                              {t("paid")}: <Uzs value={i.paid} />
                            </span>
                          )}
                        </td>
                        <td className={`${table.td} hidden text-right mid:table-cell`}>{i.paid > 0n ? <Uzs value={i.paid} /> : "—"}</td>
                        <td className={`${table.td} hidden mid:table-cell`}>{status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("payments")} />
            <div className={table.wrap}>
              <table className={`${table.table} min-w-0! max-sm:[&_:is(td,th)]:px-2 max-[379px]:text-xs max-[379px]:[&_:is(td,th)]:px-1!`}>
                <thead>
                  <tr>
                    <th className={table.th}>№</th>
                    <th className={table.th}>{t("date")}</th>
                    <th className={`${table.th} hidden mid:table-cell`}>{t("method")}</th>
                    <th className={`${table.th} text-right`}>{t("amount")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.payments.length === 0 && <EmptyRow colSpan={4}>{t("noPayments")}</EmptyRow>}
                  {data.payments.map((p) => (
                    <tr key={p.id} className={table.row}>
                      <td className={table.td}>
                        <Link href={`${base}/payments/${p.id}`} className="mr-2 font-medium hover:underline">
                          №{p.number}
                        </Link>
                        {p.reversed && <Badge tone="gray">{t("reversed")}</Badge>}
                      </td>
                      <td className={`${table.td} whitespace-nowrap`}>
                        {formatDateTime(p.receivedAt)}
                        <span className="block text-xs text-dim mid:hidden">{c(`methods.${p.method}`)}</span>
                      </td>
                      <td className={`${table.td} hidden mid:table-cell`}>{c(`methods.${p.method}`)}</td>
                      <td className={`${table.td} text-right ${p.reversed ? "text-faint line-through" : ""}`}>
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
          {a.status === "pending" && (
            <Card className="border border-brand-400/40">
              <CardHeader title={t("confirm")} subtitle={t("confirmLead")} />
              <Form action={confirmAgreementAction.bind(null, slug, a.id)}>
                {a.warnings.length > 0 && <Toggle name="warningsExplained" label={t("warningsExplained")} />}
                <Submit>{t("confirmSubmit")}</Submit>
              </Form>
            </Card>
          )}
          {open && data.remaining > 0n && (
            <Card>
              <CardHeader title={t("pay")} subtitle={t("payLead")} />
              <Form action={recordPaymentAction.bind(null, slug, a.id)}>
                <input type="hidden" name="idempotencyKey" value={randomUUID()} />
                <Field name="amount" label={t("amount")} inputMode="numeric" defaultValue={formatUzs(suggested)} />
                <ReceiptPhoto slug={slug} />
                <Select name="method" label={t("method")} options={["cash", "card", "transfer", "credit"].map((m) => ({ value: m, label: c(`methods.${m}`) }))} />
                <Field name="reference" label={t("reference")} hint={t("referenceHint")} />
                <Field name="note" label={t("note")} />
                <Submit>{t("paySubmit")}</Submit>
              </Form>
            </Card>
          )}
          {open && (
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
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-dim">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3">
                <dt className="text-dim">{t("hash")}</dt>
                <dd className="truncate font-mono text-xs" title={a.termsHash}>
                  {a.termsHash.slice(0, 16)}…
                </dd>
              </div>
            </dl>
            <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              {data.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>
                    {l.name} {l.variant} {l.serial && <span className="font-mono text-xs text-dim">{l.serial}</span>}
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
