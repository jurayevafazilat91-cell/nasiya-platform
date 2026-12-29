import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyRow, SearchForm } from "@/components/data";
import { Field, Form, Submit, TextArea, Toggle } from "@/components/form";
import { HeroButton, PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { businessDate, formatDate } from "@/lib/dates";
import { titled } from "@/lib/title";
import { formatPhone } from "@/lib/validation";
import { requireMember } from "@/server/auth/session";
import { duplicateGroups, listCustomers } from "@/server/services/customers";
import { LIST_LIMIT } from "@/server/services/context";
import { createCustomerAction } from "./actions";

export const generateMetadata = titled("customers.title");

export default async function CustomersPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const [{ slug }, { q }] = await Promise.all([params, searchParams]);
  const member = await requireMember(slug);
  const [t, c, list, dupes] = await Promise.all([getTranslations("customers"), getTranslations("common"), listCustomers(member, { q }), duplicateGroups(member)]);
  const base = `/app/${slug}`;

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} actions={<HeroButton href="#add">{t("add")}</HeroButton>}>
        {/* The top bar hides its own customer search beside this one (layout.tsx). */}
        <div id="customer-search">
          <SearchForm label={t("search")} placeholder={t("searchPlaceholder")} q={q} submit={c("find")} />
        </div>
      </PageHero>
      <div className="mt-4 grid grid-cols-1 gap-4 wide:grid-cols-3">
        <div className="space-y-4 wide:col-span-2">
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
              <table className={`${table.table} min-w-0! max-sm:[&_:is(td,th)]:px-2`}>
                <thead>
                  <tr>
                    <th className={table.th}>{t("fullName")}</th>
                    <th className={`${table.th} hidden mid:table-cell`}>{t("phone")}</th>
                    <th className={`${table.th} text-right`}>{t("openAgreements")}</th>
                    <th className={`${table.th} hidden mid:table-cell`}>{t("since")}</th>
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
                        <span className="block font-mono text-xs whitespace-nowrap text-dim mid:hidden">{formatPhone(r.phone)}</span>
                      </td>
                      <td className={`${table.td} hidden font-mono text-xs mid:table-cell`}>{formatPhone(r.phone)}</td>
                      <td className={`${table.td} text-right`}>{r.openAgreements > 0 ? <Badge tone="violet">{r.openAgreements}</Badge> : "—"}</td>
                      <td className={`${table.td} hidden whitespace-nowrap mid:table-cell`}>{formatDate(businessDate(r.createdAt))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.length >= LIST_LIMIT && <p className="mt-4 text-xs text-dim">{c("limited", { count: LIST_LIMIT })}</p>}
          </Card>
        </div>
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
      </div>
    </>
  );
}
