import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyRow, SearchForm, Uzs } from "@/components/data";
import { Field, Form, Submit, Toggle } from "@/components/form";
import { HeroButton, PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { formatUzs } from "@/lib/money";
import { titled } from "@/lib/title";
import { requireMember } from "@/server/auth/session";
import { listProducts } from "@/server/services/catalog";
import { LIST_LIMIT } from "@/server/services/context";
import { createProductAction } from "./actions";

export const generateMetadata = titled("products.title");

// What a product costs now: one price, or from the cheapest to the dearest variant still on sale.
function Price({ variants }: { variants: { price: bigint; isActive: boolean }[] }) {
  const active = variants.filter((v) => v.isActive);
  const prices = (active.length ? active : variants).map((v) => v.price).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!prices.length) return null;
  const last = prices[prices.length - 1];
  return (
    <>
      {prices[0] !== last && <span className="whitespace-nowrap tabular-nums">{formatUzs(prices[0])} – </span>}
      <Uzs value={last} />
    </>
  );
}

export default async function ProductsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const [{ slug }, { q }] = await Promise.all([params, searchParams]);
  const member = await requireMember(slug);
  const [t, c, list] = await Promise.all([getTranslations("products"), getTranslations("common"), listProducts(member, { q })]);
  const base = `/app/${slug}`;

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} actions={<HeroButton href="#add">{t("add")}</HeroButton>}>
        <SearchForm label={t("search")} placeholder={t("searchPlaceholder")} q={q} submit={c("find")} />
      </PageHero>
      <div className="mt-4 grid grid-cols-1 gap-4 wide:grid-cols-3">
        <Card className="wide:col-span-2">
          <CardHeader title={t("list")} subtitle={t("listLead", { count: list.reduce((n, p) => n + p.variants.length, 0) })} />
          <div className={table.wrap}>
            <table className={`${table.table} min-w-0! max-sm:[&_:is(td,th)]:px-2`}>
              <thead>
                <tr>
                  <th className={table.th}>{t("name")}</th>
                  <th className={`${table.th} hidden mid:table-cell`}>{t("sku")}</th>
                  <th className={`${table.th} text-right`}>{t("price")}</th>
                  <th className={`${table.th} hidden mid:table-cell`}>{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && <EmptyRow colSpan={4}>{t("empty")}</EmptyRow>}
                {list.map((p) => {
                  const skus = p.variants.map((v) => v.sku).join(", ");
                  const status = (
                    <Badge tone={p.isActive ? "green" : "gray"} dot>
                      {p.isActive ? c("active") : c("inactive")}
                    </Badge>
                  );
                  return (
                    <tr key={p.id} className={table.row}>
                      <td className={table.td}>
                        <Link href={`${base}/products/${p.id}`} className="font-medium hover:underline">
                          {p.name}
                        </Link>
                        <p className="text-xs text-dim">{[p.brand, p.category, p.isSerialized && t("serialized")].filter(Boolean).join(" · ")}</p>
                        <p className="font-mono text-xs break-words text-dim mid:hidden">{skus}</p>
                      </td>
                      <td className={`${table.td} hidden font-mono text-xs mid:table-cell`}>{skus}</td>
                      <td className={`${table.td} text-right`}>
                        <Price variants={p.variants} />
                        <span className="mt-1.5 block mid:hidden">{status}</span>
                      </td>
                      <td className={`${table.td} hidden mid:table-cell`}>{status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {list.length >= LIST_LIMIT && <p className="mt-4 text-xs text-dim">{c("limited", { count: LIST_LIMIT })}</p>}
        </Card>
        <Card id="add" className="h-fit scroll-mt-24">
          <CardHeader title={t("add")} subtitle={t("addLead")} />
          <Form action={createProductAction.bind(null, slug)}>
            <Field name="productName" label={t("name")} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field name="brand" label={t("brand")} />
              <Field name="category" label={t("category")} />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field name="variantName" label={t("variantName")} hint={t("variantHint")} />
              <Field name="sku" label={t("sku")} />
            </div>
            <Field name="barcode" label={t("barcode")} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field name="price" label={t("price")} inputMode="numeric" />
              <Field name="cost" label={t("cost")} inputMode="numeric" defaultValue="0" />
            </div>
            <Field name="warrantyMonths" label={t("warranty")} inputMode="numeric" />
            <Toggle name="isSerialized" label={t("serializedLabel")} />
            <Submit>{t("create")}</Submit>
          </Form>
        </Card>
      </div>
    </>
  );
}
