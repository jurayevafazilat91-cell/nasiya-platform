import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Facts, Uzs } from "@/components/data";
import { Field, Form, Submit } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { PrintButton } from "@/components/print-button";
import { Badge, Card, CardHeader } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/dates";
import { found } from "@/server/actions";
import { requireAny } from "@/server/auth/session";
import { getPayment, PAYMENT_READERS } from "@/server/services/payments";
import { reversePaymentAction } from "../actions";

// The payment receipt (USER_FLOWS 8, step 5): where the money went and what is left to pay.
export default async function PaymentPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireAny(slug, ...PAYMENT_READERS);
  const [t, a, c, data] = await Promise.all([getTranslations("payments"), getTranslations("agreements"), getTranslations("common"), found(getPayment(member, id))]);
  const { payment: p } = data;
  const base = `/app/${slug}`;

  return (
    <>
      <PageHero
        title={t("number", { number: p.number })}
        breadcrumb={[{ href: `${base}/payments`, label: t("title") }]}
        badge={
          data.reversed ? (
            <Badge tone="gray" dot>
              {t("reversed")}
            </Badge>
          ) : data.reconciled ? (
            <Badge tone="green" dot>
              {t("reconciled")}
            </Badge>
          ) : undefined
        }
      />
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-3xl font-bold">
                <Uzs value={p.amount} />
              </p>
              <p className="text-sm text-slate-500">{formatDateTime(p.receivedAt)}</p>
            </div>
            <PrintButton label={c("print")} />
          </div>
          <Facts
            items={[
              [t("customer"), data.customerName],
              [
                t("agreement"),
                <Link key="a" href={`${base}/agreements/${p.agreementId}`} className="hover:underline">
                  №{data.agreementNumber}
                </Link>,
              ],
              [t("method"), c(`methods.${p.method}`)],
              [t("reference"), p.reference ?? "—"],
              [t("branch"), data.branchName],
              [t("cashier"), data.cashierName ?? "—"],
              [t("toCredit"), data.toCredit > 0n ? <Uzs key="c" value={data.toCredit} /> : "—"],
              [t("remaining"), <Uzs key="r" value={data.remaining} strong />],
            ]}
          />
          <h2 className="mt-6 mb-2 text-sm font-bold">{t("allocations")}</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {data.allocations.length === 0 && <li className="py-2 text-slate-500">{t("noAllocations")}</li>}
            {data.allocations.map((x) => (
              <li key={x.seq} className="flex justify-between py-2">
                <span>
                  {x.seq === 0 ? a("down") : `${x.seq}.`} {formatDate(x.dueDate)}
                </span>
                <Uzs value={x.amount} />
              </li>
            ))}
          </ul>
          {p.note && <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm text-slate-600">{p.note}</p>}
        </Card>

        <div className="space-y-4 print:hidden">
          {data.reversal && (
            <Card>
              <CardHeader title={t("reversal")} />
              <p className="text-sm text-slate-600">{formatDateTime(data.reversal.createdAt)}</p>
              <p className="mt-1 text-sm">{data.reversal.reason}</p>
            </Card>
          )}
          {!data.reversed && member.permissions.has("payment.reverse") && (
            <Card>
              <CardHeader title={t("reverse")} subtitle={t("reverseLead")} />
              <Form action={reversePaymentAction.bind(null, slug, p.id)}>
                <Field name="reason" label={t("reason")} />
                <Submit>{t("reverseSubmit")}</Submit>
              </Form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
