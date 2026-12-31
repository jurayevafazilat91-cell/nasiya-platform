import { randomUUID } from "node:crypto";
import { Send } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AGREEMENT_TONE, EmptyRow, isVoid, SALE_TONE, Uzs } from "@/components/data";
import { Field, Form, Select, Submit, TextArea, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { PortalLink } from "@/components/portal-link";
import { Badge, Card, CardHeader, InfoTile, table } from "@/components/ui";
import { businessDate, formatDate } from "@/lib/dates";
import { inviteText } from "@/lib/reminder";
import { titled } from "@/lib/title";
import { formatPhone } from "@/lib/validation";
import { found } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { getCustomer } from "@/server/services/customers";
import { botStatus, issueTelegramLink } from "@/server/services/telegram";
import { ByHand } from "../../due-detail";
import { deleteCustomerAction, issuePortalAction, refundCreditAction, revokePortalAction, unlinkTelegramAction, updateCustomerAction } from "../actions";
import { MergeForm } from "./merge-form";

export const generateMetadata = titled("customers.title");

export default async function CustomerPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireMember(slug);
  const [t, a, sale, c, customer, bot] = await Promise.all([getTranslations("customers"), getTranslations("agreements"), getTranslations("sales"), getTranslations("common"), found(getCustomer(member, id)), botStatus(member)]);
  const base = `/app/${slug}`;
  if (customer.mergedIntoId) redirect(`${base}/customers/${customer.mergedIntoId}`);
  // A bot cannot write first (D-035), so the seller sends its link from their own Telegram.
  const invite = bot && !customer.removedAt && !customer.telegramChatId && inviteText(member.tenant.name, (await issueTelegramLink(member, id)).path);

  return (
    <>
      <PageHero title={customer.fullName} breadcrumb={[{ href: `${base}/customers`, label: t("title") }]} lead={formatPhone(customer.phone)} badge={customer.removedAt && <Badge tone="gray">{t("removed")}</Badge>} />
      <div className="mt-4 grid grid-cols-1 gap-4 wide:grid-cols-3">
        <div className="space-y-4 wide:col-span-2">
          <Card>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <InfoTile label={t("phone")}>{formatPhone(customer.phone)}</InfoTile>
              <InfoTile label={t("phone2")}>{customer.phone2 ? formatPhone(customer.phone2) : "—"}</InfoTile>
              <InfoTile label={t("credit")}>
                <Uzs value={customer.credit} />
              </InfoTile>
              <InfoTile label={t("address")}>{customer.address ?? "—"}</InfoTile>
              <InfoTile label={t("consent")}>{[customer.consent.telegram && "Telegram", customer.consent.sms && "SMS"].filter(Boolean).join(", ") || t("noConsent")}</InfoTile>
              <InfoTile label={t("since")}>{formatDate(businessDate(customer.createdAt))}</InfoTile>
            </dl>
            {customer.notes && <p className="mt-3 rounded-xl bg-inset px-4 py-3 text-sm text-dim">{customer.notes}</p>}
          </Card>

          <Card>
            <CardHeader title={a("title")} />
            <div tabIndex={0} role="region" aria-label={a("title")} className={table.wrap}>
              <table className={`${table.table} min-w-0! max-sm:[&_:is(td,th)]:px-2`}>
                <thead>
                  <tr>
                    <th className={table.th}>№</th>
                    <th className={`${table.th} hidden text-right mid:table-cell`}>{a("total")}</th>
                    <th className={`${table.th} text-right`}>{a("remaining")}</th>
                    <th className={`${table.th} hidden text-right mid:table-cell`}>{a("overdue")}</th>
                    <th className={`${table.th} hidden mid:table-cell`}>{a("nextDue")}</th>
                    <th className={`${table.th} hidden mid:table-cell`}>{a("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {customer.agreements.length === 0 && <EmptyRow colSpan={6}>{a("empty")}</EmptyRow>}
                  {customer.agreements.map((x) => {
                    const status = (
                      <Badge tone={AGREEMENT_TONE[x.view]} dot>
                        {a(`views.${x.view}`)}
                      </Badge>
                    );
                    return (
                      <tr key={x.id} className={table.row}>
                        <td className={table.td}>
                          <Link href={`${base}/agreements/${x.id}`} className="font-medium hover:underline">
                            №{x.number}
                          </Link>
                          <span className="mt-1 block text-xs text-dim mid:hidden">
                            {a("total")}: <Uzs value={x.total} />
                          </span>
                          {x.nextDue && (
                            <span className="block text-xs text-dim mid:hidden">
                              {a("nextDue")}: {formatDate(x.nextDue)}
                            </span>
                          )}
                        </td>
                        <td className={`${table.td} hidden text-right mid:table-cell`}>
                          <Uzs value={x.total} />
                        </td>
                        <td className={`${table.td} text-right`}>
                          <Uzs value={x.total - x.paid} strong />
                          {x.overdue > 0n && (
                            <span className="block text-xs text-down mid:hidden">
                              {a("overdue")}: <Uzs value={x.overdue} />
                            </span>
                          )}
                          <span className="mt-1.5 block mid:hidden">{status}</span>
                        </td>
                        <td className={`${table.td} hidden text-right mid:table-cell ${x.overdue > 0n ? "text-down" : ""}`}>{x.overdue > 0n ? <Uzs value={x.overdue} /> : "—"}</td>
                        <td className={`${table.td} hidden mid:table-cell`}>{x.nextDue ? formatDate(x.nextDue) : "—"}</td>
                        <td className={`${table.td} hidden mid:table-cell`}>{status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("sales")} />
            <ul className="divide-y divide-line text-sm">
              {customer.sales.length === 0 && <li className="py-3 text-dim">{t("noSales")}</li>}
              {customer.sales.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={`${base}/sales/${s.id}`} className="font-medium hover:underline">
                      №{s.number}
                    </Link>
                    {s.status !== "completed" && <Badge tone={SALE_TONE[s.status]}>{sale(`statuses.${s.status}`)}</Badge>}
                  </span>
                  <span className="text-dim">{formatDate(businessDate(s.createdAt))}</span>
                  <span className={isVoid(s.status) ? "text-faint line-through" : ""}>
                    <Uzs value={s.total} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4">
          {!customer.removedAt && (
            <Card>
              <CardHeader title={t("portal")} subtitle={t("portalLead")} />
              <PortalLink action={issuePortalAction.bind(null, slug, customer.id)} />
              <Form action={revokePortalAction.bind(null, slug, customer.id)} className="mt-3">
                <Submit compact>{t("portalRevoke")}</Submit>
              </Form>
            </Card>
          )}
          {bot && !customer.removedAt && (
            <Card>
              <CardHeader title={t("telegram")} subtitle={t("telegramLead")} action={customer.telegramChatId && <Badge tone="green">{t("telegramLinked")}</Badge>} />
              {customer.telegramChatId ? (
                <Form action={unlinkTelegramAction.bind(null, slug, customer.id)}>
                  <Submit compact>{t("telegramUnlink")}</Submit>
                </Form>
              ) : (
                invite && (
                  <div className="space-y-3">
                    <p className="text-sm break-words">{invite}</p>
                    <a href={`https://t.me/+${customer.phone}?text=${encodeURIComponent(invite)}`} target="_blank" rel="noreferrer" className="btn-violet">
                      <Send aria-hidden className="size-4" />
                      {t("telegramSend")}
                    </a>
                    <p className="text-xs text-dim text-pretty">{t("telegramSendHint")}</p>
                    <ByHand phone={customer.phone} text={invite} />
                  </div>
                )
              )}
            </Card>
          )}
          {customer.credit > 0n && (
            <Card>
              <CardHeader title={t("refund")} subtitle={t("refundLead")} />
              <Form action={refundCreditAction.bind(null, slug, customer.id)}>
                <input type="hidden" name="idempotencyKey" value={randomUUID()} />
                <Field name="amount" label={t("amount")} inputMode="numeric" defaultValue={customer.credit.toString()} />
                <Select name="method" label={t("method")} options={["cash", "card", "transfer"].map((m) => ({ value: m, label: c(`methods.${m}`) }))} />
                <Field name="reason" label={t("reason")} />
                <Submit>{t("refundSubmit")}</Submit>
              </Form>
            </Card>
          )}
          {!customer.removedAt && (
            <>
              <Card>
                <CardHeader title={t("edit")} />
                <Form action={updateCustomerAction.bind(null, slug, customer.id)}>
                  <Field name="fullName" label={t("fullName")} defaultValue={customer.fullName} />
                  <Field name="phone" label={t("phone")} type="tel" inputMode="tel" defaultValue={formatPhone(customer.phone)} />
                  <Field name="phone2" label={t("phone2")} type="tel" inputMode="tel" defaultValue={customer.phone2 ? formatPhone(customer.phone2) : ""} />
                  <Field name="address" label={t("address")} defaultValue={customer.address ?? ""} />
                  <TextArea name="notes" label={t("notes")} defaultValue={customer.notes ?? ""} />
                  <Toggle name="consentTelegram" label={t("consentTelegram")} defaultChecked={!!customer.consent.telegram} />
                  <Toggle name="consentSms" label={t("consentSms")} defaultChecked={!!customer.consent.sms} />
                  <Submit>{c("save")}</Submit>
                </Form>
              </Card>
              <Card>
                <CardHeader title={t("merge")} subtitle={t("mergeLead")} />
                <MergeForm slug={slug} id={customer.id} />
              </Card>
              <Card>
                <CardHeader title={t("delete")} subtitle={t(customer.sales.length > 0 ? "deleteLeadSales" : "deleteLead")} />
                <Form action={deleteCustomerAction.bind(null, slug, customer.id)}>
                  <Toggle name="confirm" label={t("deleteConfirm")} />
                  <Submit compact>{t("deleteSubmit")}</Submit>
                </Form>
              </Card>
            </>
          )}
        </div>
      </div>
    </>
  );
}
