import { getTranslations } from "next-intl/server";
import { Uzs } from "@/components/data";
import { Field, Form, Submit, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { found } from "@/server/actions";
import { requireAny } from "@/server/auth/session";
import { getProduct } from "@/server/services/catalog";
import { addVariantAction, updateProductAction, updateVariantAction } from "../actions";

export default async function ProductPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireAny(slug, "product.manage", "sale.create");
  const [t, c, { product, variants }] = await Promise.all([getTranslations("products"), getTranslations("common"), found(getProduct(member, id))]);
  const base = `/app/${slug}`;
  const canManage = member.permissions.has("product.manage");
  const canCost = member.permissions.has("cost.view");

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
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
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
                        {v.barcode && <span className="block text-faint">{v.barcode}</span>}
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
                <details key={v.id} className="mt-3 rounded-xl bg-inset px-4 py-2">
                  <summary className="cursor-pointer text-sm font-medium">{t("editVariant", { sku: v.sku })}</summary>
                  <Form action={updateVariantAction.bind(null, slug, v.id)} className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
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
