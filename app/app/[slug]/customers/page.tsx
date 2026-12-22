import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyRow, SearchForm } from "@/components/data";
import { Field, Form, Submit, TextArea, Toggle } from "@/components/form";
import { HeroButton, PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { businessDate, formatDate } from "@/lib/dates";
import { formatPhone } from "@/lib/validation";
import { requireAny } from "@/server/auth/session";
import { CUSTOMER_READERS, duplicateGroups, listCustomers } from "@/server/services/customers";
import { createCustomerAction } from "./actions";

export default async function CustomersPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const [{ slug }, { q }] = await Promise.all([params, searchParams]);
  const member = await requireAny(slug, ...CUSTOMER_READERS);
  const canCreate = member.permissions.has("customer.create");
  const canMerge = member.permissions.has("customer.merge");
  const [t, c, list, dupes] = await Promise.all([getTranslations("customers"), getTranslations("common"), listCustomers(member, { q }), canMerge ? duplicateGroups(member) : []]);
  const base = `/app/${slug}`;
  const shown = (phone: string) => (/^\d{12}$/.test(phone) ? formatPhone(phone) : phone);

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} actions={canCreate && <HeroButton href="#add">{t("add")}</HeroButton>}>
        <SearchForm label={t("search")} placeholder={t("searchPlaceholder")} q={q} submit={c("find")} />
      </PageHero>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {dupes.length > 0 && (
            <Card className="border border-warn/40 bg-warn/10">
              <CardHeader title={t("duplicates")} subtitle={t("duplicatesLead", { count: dupes.length })} />
              <ul className="space-y-1 text-sm">
                {dupes.map((g) => (
                  <li key={g[0].phone}>
                    <span className="font-mono">{formatPhone(g[0].phone)}</span>:{" "}
                    {g.map((d, i) => (
                      <span key={d.id}>
                        {i > 0 && ", "}
                        <Link href={`${base}/customers/${d.id}`} className="font-medium underline">
                          {d.fullName}
                        </Link>
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <CardHeader title={t("list")} subtitle={t("listLead", { count: list.length })} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>{t("fullName")}</th>
                    <th className={table.th}>{t("phone")}</th>
                    <th className={`${table.th} text-right`}>{t("openAgreements")}</th>
                    <th className={table.th}>{t("since")}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.length === 0 && <EmptyRow colSpan={4}>{t("empty")}</EmptyRow>}
                  {list.map((r) => (
                    <tr key={r.id} className={table.row}>
                      <td className={table.td}>
                        <Link href={`${base}/customers/${r.id}`} className="font-medium hover:underline">
                          {r.fullName}
                        </Link>
                      </td>
                      <td className={`${table.td} font-mono text-xs`}>{shown(r.phone)}</td>
                      <td className={`${table.td} text-right`}>{r.openAgreements > 0 ? <Badge tone="violet">{r.openAgreements}</Badge> : "—"}</td>
                      <td className={`${table.td} whitespace-nowrap`}>{formatDate(businessDate(r.createdAt))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        {canCreate && (
          <Card id="add" className="h-fit scroll-mt-24">
            <CardHeader title={t("add")} subtitle={t("addLead")} />
            <Form action={createCustomerAction.bind(null, slug)}>
              <Field name="fullName" label={t("fullName")} autoComplete="off" />
              <Field name="phone" label={t("phone")} type="tel" inputMode="tel" hint={t("phoneHint")} />
              <Field name="phone2" label={t("phone2")} type="tel" inputMode="tel" />
              <Field name="address" label={t("address")} />
              <TextArea name="notes" label={t("notes")} hint={t("notesHint")} />
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium text-soft">{t("consent")}</legend>
                <Toggle name="consentTelegram" label={t("consentTelegram")} />
                <Toggle name="consentSms" label={t("consentSms")} />
              </fieldset>
              <Toggle name="confirmDuplicate" label={t("confirmDuplicate")} />
              <Submit>{t("create")}</Submit>
            </Form>
          </Card>
        )}
      </div>
    </>
  );
}
