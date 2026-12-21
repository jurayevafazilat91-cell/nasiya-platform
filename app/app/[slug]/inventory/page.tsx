import { getTranslations } from "next-intl/server";
import { EmptyRow } from "@/components/data";
import { Field, Form, Select, Submit, TextArea } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import type { Permission } from "@/server/authz/permissions";
import { requireAny } from "@/server/auth/session";
import { allBranches, listProducts, listTransfers, myBranches } from "@/server/services/catalog";
import { adjustStockAction, receiveStockAction, receiveTransferAction, sendTransferAction } from "../products/actions";

// Receiving, adjustments and transfers between branches (USER_FLOWS 3).
export default async function InventoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireAny(slug, "inventory.receive", "inventory.adjust", "inventory.transfer");
  const can = (p: Permission) => member.permissions.has(p);
  const [t, p, c, products, mine, every] = await Promise.all([
    getTranslations("inventory"),
    getTranslations("products"),
    getTranslations("common"),
    listProducts(member),
    myBranches(member),
    allBranches(member),
  ]);
  const seesTransfers = can("inventory.transfer") || can("inventory.receive");
  const transfers = seesTransfers ? await listTransfers(member) : [];
  const variantOptions = products
    .filter((x) => x.isActive)
    .flatMap((x) => x.variants.filter((v) => v.isActive).map((v) => ({ value: v.id, label: `${x.name}${v.name ? ` ${v.name}` : ""} · ${v.sku}${x.isSerialized ? " · IMEI" : ""}` })));
  const myOptions = mine.map((b) => ({ value: b.id, label: b.name }));
  const allOptions = every.filter((b) => b.isActive).map((b) => ({ value: b.id, label: b.name }));
  const branchName = (id: string) => every.find((b) => b.id === id)?.name ?? "—";
  const noVariants = variantOptions.length === 0;

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {can("inventory.receive") && (
          <Card id="receive">
            <CardHeader title={t("receive")} subtitle={t("receiveLead")} />
            {noVariants ? (
              <p className="text-sm text-slate-500">{t("noProducts")}</p>
            ) : (
              <Form action={receiveStockAction.bind(null, slug)}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select name="branchId" label={t("branch")} options={myOptions} />
                  <Select name="variantId" label={t("variant")} options={variantOptions} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field name="qty" label={t("qty")} inputMode="numeric" hint={t("qtyHint")} />
                  {can("cost.view") ? <Field name="unitCost" label={t("unitCost")} inputMode="numeric" hint={t("unitCostHint")} /> : <input type="hidden" name="unitCost" value="" />}
                </div>
                <TextArea name="codes" label={t("codes")} hint={t("codesHint")} rows={4} />
                <Field name="note" label={t("note")} />
                <Submit>{t("receiveSubmit")}</Submit>
              </Form>
            )}
          </Card>
        )}
        {can("inventory.adjust") && (
          <Card id="adjust">
            <CardHeader title={t("adjust")} subtitle={t("adjustLead")} />
            {noVariants ? (
              <p className="text-sm text-slate-500">{t("noProducts")}</p>
            ) : (
              <Form action={adjustStockAction.bind(null, slug)}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select name="branchId" label={t("branch")} options={myOptions} />
                  <Select name="variantId" label={t("variant")} options={variantOptions} />
                </div>
                <Field name="delta" label={t("delta")} inputMode="numeric" hint={t("deltaHint")} />
                <Field name="reason" label={t("reason")} />
                <Submit>{t("adjustSubmit")}</Submit>
              </Form>
            )}
          </Card>
        )}
        {can("inventory.transfer") && allOptions.length > 1 && (
          <Card id="transfer">
            <CardHeader title={t("transfer")} subtitle={t("transferLead")} />
            <Form action={sendTransferAction.bind(null, slug)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select name="fromBranchId" label={t("from")} options={myOptions} />
                <Select name="toBranchId" label={t("to")} options={allOptions} defaultValue={allOptions.find((b) => b.value !== myOptions[0]?.value)?.value} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select name="variantId" label={t("variantOptional")} options={[{ value: "", label: "—" }, ...variantOptions]} />
                <Field name="qty" label={t("qty")} inputMode="numeric" />
              </div>
              <TextArea name="codes" label={t("transferCodes")} hint={t("transferCodesHint")} rows={3} />
              <Field name="note" label={t("note")} />
              <Submit>{t("transferSubmit")}</Submit>
            </Form>
          </Card>
        )}
        <Card className={`lg:col-span-2 ${seesTransfers ? "" : "hidden"}`}>
          <CardHeader title={t("transfers")} />
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>№</th>
                  <th className={table.th}>{t("date")}</th>
                  <th className={table.th}>{t("from")}</th>
                  <th className={table.th}>{t("to")}</th>
                  <th className={`${table.th} text-right`}>{t("qty")}</th>
                  <th className={table.th}>{p("status")}</th>
                  <th className={table.th}>
                    <span className="sr-only">{c("open")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {transfers.length === 0 && <EmptyRow colSpan={7}>{t("noTransfers")}</EmptyRow>}
                {transfers.map((tr) => (
                  <tr key={tr.id} className={table.row}>
                    <td className={`${table.td} font-bold`}>{tr.number}</td>
                    <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(tr.createdAt)}</td>
                    <td className={table.td}>{branchName(tr.fromBranchId)}</td>
                    <td className={table.td}>{branchName(tr.toBranchId)}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{tr.items}</td>
                    <td className={table.td}>
                      <Badge tone={tr.status === "received" ? "green" : "amber"} dot>
                        {t(`transferStatus.${tr.status}`)}
                      </Badge>
                    </td>
                    <td className={table.td}>
                      {tr.status === "in_transit" && can("inventory.receive") && mine.some((b) => b.id === tr.toBranchId) && (
                        <Form action={receiveTransferAction.bind(null, slug, tr.id)}>
                          <Submit compact>{t("receiveTransfer")}</Submit>
                        </Form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
