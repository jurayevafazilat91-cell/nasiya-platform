import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyRow, SearchForm, Uzs } from "@/components/data";
import { Field, Form, Submit, Toggle } from "@/components/form";
import { HeroButton, PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { requireAny } from "@/server/auth/session";
import { listProducts } from "@/server/services/catalog";
import { createProductAction } from "./actions";

export default async function ProductsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const [{ slug }, { q }] = await Promise.all([params, searchParams]);
  const member = await requireAny(slug, "product.manage", "inventory.receive", "inventory.adjust", "inventory.transfer", "sale.create");
  const [t, c, list] = await Promise.all([getTranslations("products"), getTranslations("common"), listProducts(member, { q })]);
  const base = `/app/${slug}`;
  const canManage = member.permissions.has("product.manage");
  const canCost = member.permissions.has("cost.view");

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} actions={canManage && <HeroButton href="#add">{t("add")}</HeroButton>}>
        <SearchForm label={t("search")} placeholder={t("searchPlaceholder")} q={q} submit={c("find")} />
      </PageHero>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={t("list")} subtitle={t("listLead", { count: list.length })} />
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>{t("name")}</th>
                  <th className={table.th}>{t("sku")}</th>
                  <th className={`${table.th} text-right`}>{t("price")}</th>
                  <th className={`${table.th} text-right`}>{t("onHand")}</th>
                  <th className={table.th}>{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && <EmptyRow colSpan={5}>{t("empty")}</EmptyRow>}
                {list.map((p) => (
                  <tr key={p.id} className={table.row}>
                    <td className={table.td}>
                      <Link href={`${base}/products/${p.id}`} className="font-bold hover:underline">
                        {p.name}
                      </Link>
                      <p className="text-xs text-slate-500">{[p.brand, p.category, p.isSerialized && t("serialized")].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className={`${table.td} font-mono text-xs`}>{p.variants.map((v) => v.sku).join(", ")}</td>
                    <td className={`${table.td} text-right`}>{p.variants[0] && <Uzs value={p.variants[0].price} />}</td>
                    <td className={`${table.td} text-right tabular-nums font-bold`}>{p.onHand}</td>
                    <td className={table.td}>
                      <Badge tone={p.isActive ? "green" : "gray"} dot>
                        {p.isActive ? c("active") : c("inactive")}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        {canManage && (
          <Card id="add" className="h-fit scroll-mt-24">
            <CardHeader title={t("add")} subtitle={t("addLead")} />
            <Form action={createProductAction.bind(null, slug)}>
              <Field name="productName" label={t("name")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field name="brand" label={t("brand")} />
                <Field name="category" label={t("category")} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field name="variantName" label={t("variantName")} hint={t("variantHint")} />
                <Field name="sku" label={t("sku")} />
              </div>
              <Field name="barcode" label={t("barcode")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field name="price" label={t("price")} inputMode="numeric" />
                {canCost ? <Field name="cost" label={t("cost")} inputMode="numeric" defaultValue="0" /> : <input type="hidden" name="cost" value="0" />}
              </div>
              <Field name="warrantyMonths" label={t("warranty")} inputMode="numeric" />
              <Toggle name="isSerialized" label={t("serializedLabel")} />
              <Submit>{t("create")}</Submit>
            </Form>
          </Card>
        )}
      </div>
    </>
  );
}
