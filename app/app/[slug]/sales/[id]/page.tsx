import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SALE_TONE, Uzs } from "@/components/data";
import { Checkboxes, Field, Form, Submit } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { PrintButton } from "@/components/print-button";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { serialLabel } from "@/lib/imei";
import { titled } from "@/lib/title";
import { found } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { getSale } from "@/server/services/sales";
import { cancelSaleAction, returnSaleAction } from "../actions";

export const generateMetadata = titled("sales.title");

// Sale receipt (USER_FLOWS 5), returns and cancellation.
export default async function SalePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireMember(slug);
  const [t, c, data] = await Promise.all([getTranslations("sales"), getTranslations("common"), found(getSale(member, id))]);
  const { sale } = data;
  const base = `/app/${slug}`;
  const returnable = data.lines.filter((l) => !l.returnId);

  return (
    <>
      <PageHero
        title={t("number", { number: sale.number })}
        breadcrumb={[{ href: `${base}/reports?tab=sales`, label: t("title") }]}
        badge={
          <Badge tone={SALE_TONE[sale.status]} dot>
            {t(`statuses.${sale.status}`)}
          </Badge>
        }
        actions={
          data.agreement && (
            <Link href={`${base}/agreements/${data.agreement.id}`} className="btn-violet">
              {t("agreement", { number: data.agreement.number })}
            </Link>
          )
        }
      />
      <div className="mt-4 grid grid-cols-1 gap-4 wide:grid-cols-3">
        <Card className="wide:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="text-sm">
              <p className="font-medium">{member.tenant.name}</p>
              <p className="text-dim">{formatDateTime(sale.createdAt)}</p>
              {data.customerName && (
                <p className="text-dim">
                  {t("customer")}:{" "}
                  <Link href={`${base}/customers/${sale.customerId}`} className="hover:underline">
                    {data.customerName}
                  </Link>
                </p>
              )}
            </div>
            <PrintButton label={c("print")} />
          </div>
          <div tabIndex={0} role="region" aria-label={t("number", { number: sale.number })} className={table.wrap}>
            <table className={`${table.table} min-w-0!`}>
              <thead>
                <tr>
                  <th className={table.th}>{t("item")}</th>
                  <th className={`${table.th} hidden text-right mid:table-cell`}>{t("qty")}</th>
                  <th className={`${table.th} hidden text-right mid:table-cell`}>{t("price")}</th>
                  <th className={`${table.th} hidden text-right mid:table-cell`}>{t("discount")}</th>
                  <th className={`${table.th} text-right`}>{t("total")}</th>
                </tr>
              </thead>
              <tbody>
                {data.lines.map((l) => (
                  <tr key={l.id} className={table.row}>
                    <td className={table.td}>
                      <span className={l.returnId ? "text-faint line-through" : "font-medium"}>
                        {l.name} {l.variant}
                      </span>
                      <span className="block font-mono text-xs text-dim">
                        {l.sku}
                        {l.serial && ` · ${serialLabel(l.serial)}`}
                      </span>
                      {!!l.warrantyMonths && <span className="block text-xs text-dim">{t("warranty", { months: l.warrantyMonths })}</span>}
                      <span className="mt-1 block text-xs text-soft mid:hidden">
                        {l.qty} × <Uzs value={l.unitPrice} />
                        {l.discount > 0n && (
                          <span className="block">
                            {t("discount")}: −<Uzs value={l.discount} />
                          </span>
                        )}
                      </span>
                    </td>
                    <td className={`${table.td} hidden text-right tabular-nums mid:table-cell`}>{l.qty}</td>
                    <td className={`${table.td} hidden text-right mid:table-cell`}>
                      <Uzs value={l.unitPrice} />
                    </td>
                    <td className={`${table.td} hidden text-right mid:table-cell`}>{l.discount > 0n ? <Uzs value={l.discount} /> : "—"}</td>
                    <td className={`${table.td} text-right`}>
                      <Uzs value={l.lineTotal} strong />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-dim">{t("subtotal")}</dt>
              <dd>
                <Uzs value={sale.subtotal} />
              </dd>
            </div>
            {sale.discount > 0n && (
              <div className="flex justify-between">
                <dt className="text-dim">{t("discount")}</dt>
                <dd>
                  −<Uzs value={sale.discount} />
                </dd>
              </div>
            )}
            <div className="flex justify-between text-base">
              <dt className="font-medium">{t("total")}</dt>
              <dd>
                <Uzs value={sale.total} strong />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-dim">{t("type")}</dt>
              <dd>
                {t(`types.${sale.type}`)}
                {sale.method && ` · ${c(`methods.${sale.method}`)}`}
              </dd>
            </div>
          </dl>
        </Card>

        <div className="space-y-4 print:hidden">
          {sale.type === "cash" && returnable.length > 0 && (
            <Card>
              <CardHeader title={t("return")} subtitle={t("returnLead")} />
              <Form action={returnSaleAction.bind(null, slug, sale.id)}>
                <Checkboxes name="itemIds" legend={t("returnItems")} options={returnable.map((l) => ({ value: l.id, label: `${l.name} ${l.variant ?? ""}${l.serial ? ` · ${l.serial}` : ""}` }))} />
                <Field name="reason" label={t("reason")} />
                <Submit>{t("returnSubmit")}</Submit>
              </Form>
            </Card>
          )}
          {sale.type === "installment" && sale.status !== "cancelled" && data.agreement && ["pending", "active"].includes(data.agreement.status) && (
            <Card>
              <CardHeader title={t("cancel")} subtitle={t("cancelLead")} />
              <Form action={cancelSaleAction.bind(null, slug, sale.id)}>
                <Field name="reason" label={t("reason")} />
                <Submit>{t("cancelSubmit")}</Submit>
              </Form>
            </Card>
          )}
          {data.returns.length > 0 && (
            <Card>
              <CardHeader title={t("returns")} />
              <ul className="space-y-2 text-sm">
                {data.returns.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3">
                    <span>
                      {formatDateTime(r.createdAt)}
                      <span className="block text-xs text-dim">{r.reason}</span>
                    </span>
                    <Uzs value={r.amount} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
