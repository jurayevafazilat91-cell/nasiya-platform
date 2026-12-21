import { getTranslations } from "next-intl/server";
import { EmptyRow, Uzs } from "@/components/data";
import { Field, Form, Select, Submit, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { found } from "@/server/actions";
import { requireAny } from "@/server/auth/session";
import { getProduct, myBranches } from "@/server/services/catalog";
import { addVariantAction, setLowStockAction, updateProductAction, updateVariantAction, writeOffUnitAction } from "../actions";

export default async function ProductPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireAny(slug, "product.manage", "inventory.receive", "inventory.adjust", "inventory.transfer", "sale.create");
  const [t, inv, c, data, branchList] = await Promise.all([getTranslations("products"), getTranslations("inventory"), getTranslations("common"), found(getProduct(member, id)), myBranches(member)]);
  const { product, variants, balances, units, movements } = data;
  const base = `/app/${slug}`;
  const canManage = member.permissions.has("product.manage");
  const canAdjust = member.permissions.has("inventory.adjust");
  const canCost = member.permissions.has("cost.view");
  const variantName = (vid: string) => variants.find((v) => v.id === vid)?.name || variants.find((v) => v.id === vid)?.sku || "";
  const branchOptions = branchList.map((b) => ({ value: b.id, label: b.name }));

  return (
    <>
      <PageHero
        title={product.name}
        breadcrumb={[{ href: `${base}/products`, label: t("title") }]}
        badge={
          <Badge tone={product.isActive ? "green" : "gray"} dot>
            {product.isActive ? c("active") : c("inactive")}
          </Badge>
        }
        lead={[product.brand, product.category, product.isSerialized && t("serialized"), product.warrantyMonths != null && t("warrantyValue", { months: product.warrantyMonths })].filter(Boolean).join(" · ")}
      />
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title={t("variants")} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>{t("variantName")}</th>
                    <th className={table.th}>{t("sku")}</th>
                    <th className={`${table.th} text-right`}>{t("price")}</th>
                    {canCost && <th className={`${table.th} text-right`}>{t("cost")}</th>}
                    <th className={table.th}>{t("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {variants.map((v) => (
                    <tr key={v.id} className={table.row}>
                      <td className={table.td}>{v.name || "—"}</td>
                      <td className={`${table.td} font-mono text-xs`}>
                        {v.sku}
                        {v.barcode && <span className="block text-slate-400">{v.barcode}</span>}
                      </td>
                      <td className={`${table.td} text-right`}>
                        <Uzs value={v.price} />
                      </td>
                      {canCost && <td className={`${table.td} text-right`}>{v.cost !== null && <Uzs value={v.cost} />}</td>}
                      <td className={table.td}>
                        <Badge tone={v.isActive ? "green" : "gray"}>{v.isActive ? c("active") : c("inactive")}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {canManage &&
              variants.map((v) => (
                <details key={v.id} className="mt-3 rounded-xl bg-muted/60 px-4 py-2">
                  <summary className="cursor-pointer text-sm font-bold">{t("editVariant", { sku: v.sku })}</summary>
                  <Form action={updateVariantAction.bind(null, slug, v.id)} className="mt-3 grid gap-4 sm:grid-cols-2">
                    <Field name="variantName" label={t("variantName")} defaultValue={v.name} />
                    <Field name="sku" label={t("sku")} defaultValue={v.sku} />
                    <Field name="barcode" label={t("barcode")} defaultValue={v.barcode ?? ""} />
                    <Field name="price" label={t("price")} inputMode="numeric" defaultValue={v.price.toString()} />
                    {canCost ? <Field name="cost" label={t("cost")} inputMode="numeric" defaultValue={(v.cost ?? 0n).toString()} /> : <input type="hidden" name="cost" value="0" />}
                    <div className="flex items-end justify-between gap-3 sm:col-span-2">
                      <Toggle name="isActive" label={c("active")} defaultChecked={v.isActive} />
                      <Submit compact>{c("save")}</Submit>
                    </div>
                  </Form>
                </details>
              ))}
          </Card>

          <Card>
            <CardHeader title={inv("balances")} subtitle={inv("balancesLead")} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>{inv("branch")}</th>
                    <th className={table.th}>{t("variantName")}</th>
                    <th className={`${table.th} text-right`}>{t("onHand")}</th>
                    <th className={`${table.th} text-right`}>{inv("lowStock")}</th>
                  </tr>
                </thead>
                <tbody>
                  {balances.length === 0 && <EmptyRow colSpan={4}>{inv("noStock")}</EmptyRow>}
                  {balances.map((b) => (
                    <tr key={`${b.branchId}-${b.variantId}`} className={table.row}>
                      <td className={table.td}>{b.branchName}</td>
                      <td className={table.td}>{variantName(b.variantId)}</td>
                      <td className={`${table.td} text-right font-bold tabular-nums ${b.lowStock > 0 && b.onHand <= b.lowStock ? "text-rose-600" : ""}`}>{b.onHand}</td>
                      <td className={`${table.td} text-right tabular-nums`}>{b.lowStock || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {canAdjust && branchOptions.length > 0 && (
              <Form action={setLowStockAction.bind(null, slug, variants[0].id)} className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <Select name="branchId" label={inv("branch")} options={branchOptions} />
                <Field name="lowStock" label={inv("lowStockFor", { sku: variants[0].sku })} inputMode="numeric" defaultValue="0" />
                <Submit compact>{c("save")}</Submit>
              </Form>
            )}
          </Card>

          {product.isSerialized && (
            <Card>
              <CardHeader title={inv("units")} subtitle={inv("unitsLead", { count: units.length })} />
              <div className={table.wrap}>
                <table className={table.table}>
                  <thead>
                    <tr>
                      <th className={table.th}>IMEI / S/N</th>
                      <th className={table.th}>{t("variantName")}</th>
                      <th className={table.th}>{inv("branch")}</th>
                      <th className={table.th}>{t("status")}</th>
                      {canAdjust && <th className={table.th}>{inv("writeOff")}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {units.length === 0 && <EmptyRow colSpan={5}>{inv("noUnits")}</EmptyRow>}
                    {units.map((u) => (
                      <tr key={u.id} className={table.row}>
                        <td className={`${table.td} font-mono text-xs`}>
                          {u.imei1 ?? u.serial}
                          {u.imei2 && <span className="block text-slate-400">{u.imei2}</span>}
                        </td>
                        <td className={table.td}>{variantName(u.variantId)}</td>
                        <td className={table.td}>{branchList.find((b) => b.id === u.branchId)?.name ?? "—"}</td>
                        <td className={table.td}>
                          <Badge tone={u.status === "in_stock" ? "green" : u.status === "in_transit" ? "amber" : "gray"}>{inv(`unitStatus.${u.status}`)}</Badge>
                        </td>
                        {canAdjust && (
                          <td className={table.td}>
                            {u.status === "in_stock" && (
                              <Form action={writeOffUnitAction.bind(null, slug, u.id)} className="flex items-end gap-2">
                                <Field name="reason" label={inv("reason")} />
                                <Submit compact>{inv("writeOff")}</Submit>
                              </Form>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title={inv("movements")} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>{inv("date")}</th>
                    <th className={table.th}>{inv("kind")}</th>
                    <th className={table.th}>{inv("branch")}</th>
                    <th className={`${table.th} text-right`}>{inv("qty")}</th>
                    <th className={table.th}>{inv("reason")}</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.length === 0 && <EmptyRow colSpan={5}>{inv("noMovements")}</EmptyRow>}
                  {movements.map((m) => (
                    <tr key={m.id} className={table.row}>
                      <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(m.createdAt)}</td>
                      <td className={table.td}>{inv(`kinds.${m.kind}`)}</td>
                      <td className={table.td}>{m.branchName}</td>
                      <td className={`${table.td} text-right font-bold tabular-nums ${m.qty < 0 ? "text-rose-600" : "text-emerald-700"}`}>{m.qty > 0 ? `+${m.qty}` : m.qty}</td>
                      <td className={`${table.td} text-slate-500`}>{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {canManage && (
          <div className="space-y-4">
            <Card>
              <CardHeader title={t("edit")} />
              <Form action={updateProductAction.bind(null, slug, product.id)}>
                <Field name="productName" label={t("name")} defaultValue={product.name} />
                <Field name="brand" label={t("brand")} defaultValue={product.brand ?? ""} />
                <Field name="category" label={t("category")} defaultValue={product.category ?? ""} />
                <Field name="warrantyMonths" label={t("warranty")} inputMode="numeric" defaultValue={product.warrantyMonths?.toString() ?? ""} />
                <Toggle name="isSerialized" label={t("serializedLabel")} defaultChecked={product.isSerialized} />
                <Toggle name="isActive" label={c("active")} defaultChecked={product.isActive} />
                <Submit>{c("save")}</Submit>
              </Form>
            </Card>
            <Card>
              <CardHeader title={t("addVariant")} />
              <Form action={addVariantAction.bind(null, slug, product.id)}>
                <Field name="variantName" label={t("variantName")} />
                <Field name="sku" label={t("sku")} />
                <Field name="barcode" label={t("barcode")} />
                <Field name="price" label={t("price")} inputMode="numeric" />
                {canCost ? <Field name="cost" label={t("cost")} inputMode="numeric" defaultValue="0" /> : <input type="hidden" name="cost" value="0" />}
                <input type="hidden" name="isActive" value="on" />
                <Submit>{t("addVariant")}</Submit>
              </Form>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
