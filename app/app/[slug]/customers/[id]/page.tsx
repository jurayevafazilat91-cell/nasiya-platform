import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AGREEMENT_TONE, EmptyRow, Uzs } from "@/components/data";
import { Field, Form, Select, Submit, TextArea, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { PortalLink } from "@/components/portal-link";
import { Badge, Card, CardHeader, InfoTile, table } from "@/components/ui";
import { businessDate, formatDate } from "@/lib/dates";
import { formatPhone } from "@/lib/validation";
import { found } from "@/server/actions";
import type { Permission } from "@/server/authz/permissions";
import { requireAny } from "@/server/auth/session";
import { myBranches } from "@/server/services/catalog";
import { CUSTOMER_READERS, getCustomer } from "@/server/services/customers";
import { issuePortalAction, mergeCustomerAction, refundCreditAction, revokePortalAction, updateCustomerAction } from "../actions";

export default async function CustomerPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireAny(slug, ...CUSTOMER_READERS);
  const [t, a, c, customer, branchList] = await Promise.all([getTranslations("customers"), getTranslations("agreements"), getTranslations("common"), found(getCustomer(member, id)), myBranches(member)]);
  const base = `/app/${slug}`;
  if (customer.mergedIntoId) redirect(`${base}/customers/${customer.mergedIntoId}`);
  const can = (p: Permission) => member.permissions.has(p);
  const phone = (p: string) => (/^\d{12}$/.test(p) ? formatPhone(p) : p);

  return (
    <>
      <PageHero title={customer.fullName} breadcrumb={[{ href: `${base}/customers`, label: t("title") }]} lead={phone(customer.phone)} />
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <InfoTile label={t("phone")}>{phone(customer.phone)}</InfoTile>
              <InfoTile label={t("phone2")}>{customer.phone2 ? phone(customer.phone2) : "—"}</InfoTile>
              <InfoTile label={t("credit")}>
                <Uzs value={customer.credit} />
              </InfoTile>
              <InfoTile label={t("address")}>{customer.address ?? "—"}</InfoTile>
              <InfoTile label={t("consent")}>{[customer.consent.telegram && "Telegram", customer.consent.sms && "SMS"].filter(Boolean).join(", ") || t("noConsent")}</InfoTile>
              <InfoTile label={t("since")}>{formatDate(businessDate(customer.createdAt))}</InfoTile>
            </dl>
            {customer.notes && can("customer.edit") && <p className="mt-3 rounded-xl bg-inset px-4 py-3 text-sm text-dim">{customer.notes}</p>}
          </Card>

          <Card>
            <CardHeader title={a("title")} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>№</th>
                    <th className={`${table.th} text-right`}>{a("total")}</th>
                    <th className={`${table.th} text-right`}>{a("remaining")}</th>
                    <th className={`${table.th} text-right`}>{a("overdue")}</th>
                    <th className={table.th}>{a("nextDue")}</th>
                    <th className={table.th}>{a("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {customer.agreements.length === 0 && <EmptyRow colSpan={6}>{a("empty")}</EmptyRow>}
                  {customer.agreements.map((x) => (
                    <tr key={x.id} className={table.row}>
                      <td className={table.td}>
                        <Link href={`${base}/agreements/${x.id}`} className="font-medium hover:underline">
                          №{x.number}
                        </Link>
                      </td>
                      <td className={`${table.td} text-right`}>
                        <Uzs value={x.total} />
                      </td>
                      <td className={`${table.td} text-right`}>
                        <Uzs value={x.total - x.paid} strong />
                      </td>
                      <td className={`${table.td} text-right ${x.overdue > 0n ? "text-down" : ""}`}>{x.overdue > 0n ? <Uzs value={x.overdue} /> : "—"}</td>
                      <td className={table.td}>{x.nextDue ? formatDate(x.nextDue) : "—"}</td>
                      <td className={table.td}>
                        <Badge tone={AGREEMENT_TONE[x.view]} dot>
                          {a(`views.${x.view}`)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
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
                  <Link href={`${base}/sales/${s.id}`} className="font-medium hover:underline">
                    №{s.number}
                  </Link>
                  <span className="text-dim">{formatDate(businessDate(s.createdAt))}</span>
                  <Uzs value={s.total} />
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4">
          {can("customer.edit") && (
            <Card>
              <CardHeader title={t("portal")} subtitle={t("portalLead")} />
              <PortalLink action={issuePortalAction.bind(null, slug, customer.id)} />
              <Form action={revokePortalAction.bind(null, slug, customer.id)} className="mt-3">
                <Submit compact>{t("portalRevoke")}</Submit>
              </Form>
            </Card>
          )}
          {can("refund.issue") && customer.credit > 0n && (
            <Card>
              <CardHeader title={t("refund")} subtitle={t("refundLead")} />
              <Form action={refundCreditAction.bind(null, slug, customer.id)}>
                <input type="hidden" name="idempotencyKey" value={randomUUID()} />
                <Field name="amount" label={t("amount")} inputMode="numeric" defaultValue={customer.credit.toString()} />
                <Select name="method" label={t("method")} options={["cash", "card", "transfer"].map((m) => ({ value: m, label: c(`methods.${m}`) }))} />
                <Select name="branchId" label={t("branch")} options={branchList.map((b) => ({ value: b.id, label: b.name }))} />
                <Field name="reason" label={t("reason")} />
                <Submit>{t("refundSubmit")}</Submit>
              </Form>
            </Card>
          )}
          {can("customer.edit") && customer.rawPhone && (
            <Card>
              <CardHeader title={t("edit")} />
              <Form action={updateCustomerAction.bind(null, slug, customer.id)}>
                <Field name="fullName" label={t("fullName")} defaultValue={customer.fullName} />
                <Field name="phone" label={t("phone")} type="tel" inputMode="tel" defaultValue={customer.rawPhone} />
                <Field name="phone2" label={t("phone2")} type="tel" inputMode="tel" defaultValue={customer.phone2 ?? ""} />
                <Field name="address" label={t("address")} defaultValue={customer.address ?? ""} />
                <TextArea name="notes" label={t("notes")} defaultValue={customer.notes ?? ""} />
                <Toggle name="consentTelegram" label={t("consentTelegram")} defaultChecked={!!customer.consent.telegram} />
                <Toggle name="consentSms" label={t("consentSms")} defaultChecked={!!customer.consent.sms} />
                <Submit>{c("save")}</Submit>
              </Form>
            </Card>
          )}
          {can("customer.merge") && (
            <Card>
              <CardHeader title={t("merge")} subtitle={t("mergeLead")} />
              <Form action={mergeCustomerAction.bind(null, slug, customer.id)}>
                <Field name="intoId" label={t("mergeInto")} hint={t("mergeIntoHint")} />
                <Submit compact>{t("mergeSubmit")}</Submit>
              </Form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
