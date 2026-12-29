import { getTranslations } from "next-intl/server";
import { Uzs } from "@/components/data";
import { Field, Form, Submit, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { titled } from "@/lib/title";
import { found } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { getProduct } from "@/server/services/catalog";
import { addVariantAction, updateProductAction, updateVariantAction } from "../actions";

export const generateMetadata = titled("products.title");

export default async function ProductPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireMember(slug);
  const [t, c, { product, variants }] = await Promise.all([getTranslations("products"), getTranslations("common"), found(getProduct(member, id))]);
  const base = `/app/${slug}`;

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
      <div className="mt-4 grid grid-cols-1 gap-4 wide:grid-cols-3">
        <div className="space-y-4 wide:col-span-2">
          <Card>
            <CardHeader title={t("variants")} />
            <div tabIndex={0} role="region" aria-label={t("variants")} className={table.wrap}>
              <table className={`${table.table} min-w-0! max-sm:[&_:is(td,th)]:px-2`}>
                <thead>
                  <tr>
                    <th className={table.th}>{t("variantName")}</th>
                    <th className={`${table.th} hidden mid:table-cell`}>{t("sku")}</th>
                    <th className={`${table.th} text-right`}>{t("price")}</th>
                    <th className={`${table.th} hidden text-right mid:table-cell`}>{t("cost")}</th>
                    <th className={`${table.th} hidden mid:table-cell`}>{t("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {variants.map((v) => {
                    const codes = (
                      <>
                        {v.sku}
                        {v.barcode && <span className="block text-faint">{v.barcode}</span>}
                      </>
                    );
                    const status = <Badge tone={v.isActive ? "green" : "gray"}>{v.isActive ? c("active") : c("inactive")}</Badge>;
                    return (
                      <tr key={v.id} className={table.row}>
                        <td className={table.td}>
                          {v.name || "—"}
                          <span className="block font-mono text-xs break-all mid:hidden">{codes}</span>
                          <span className="mt-1.5 block mid:hidden">{status}</span>
                        </td>
                        <td className={`${table.td} hidden font-mono text-xs mid:table-cell`}>{codes}</td>
                        <td className={`${table.td} text-right`}>
                          <Uzs value={v.price} />
                          <span className="block text-xs text-dim mid:hidden">
                            {t("cost")}: <Uzs value={v.cost} />
                          </span>
                        </td>
                        <td className={`${table.td} hidden text-right mid:table-cell`}>
                          <Uzs value={v.cost} />
                        </td>
                        <td className={`${table.td} hidden mid:table-cell`}>{status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {variants.map((v) => (
              <details key={v.id} className="mt-3 rounded-xl bg-inset px-4 py-2">
                <summary className="cursor-pointer text-sm font-medium">{t("editVariant", { sku: v.sku })}</summary>
                <Form action={updateVariantAction.bind(null, slug, v.id)} className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field name="variantName" label={t("variantName")} defaultValue={v.name} />
                  <Field name="sku" label={t("sku")} defaultValue={v.sku} />
                  <Field name="barcode" label={t("barcode")} defaultValue={v.barcode ?? ""} />
                  <Field name="price" label={t("price")} inputMode="numeric" defaultValue={v.price.toString()} />
                  <Field name="cost" label={t("cost")} inputMode="numeric" defaultValue={v.cost.toString()} />
                  <div className="flex items-end justify-between gap-3 sm:col-span-2">
                    <Toggle name="isActive" label={c("active")} defaultChecked={v.isActive} />
                    <Submit compact>{c("save")}</Submit>
                  </div>
                </Form>
              </details>
            ))}
          </Card>

        </div>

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
              <Field name="cost" label={t("cost")} inputMode="numeric" defaultValue="0" />
              <input type="hidden" name="isActive" value="on" />
              <Submit>{t("addVariant")}</Submit>
            </Form>
          </Card>
        </div>
      </div>
    </>
  );
}
