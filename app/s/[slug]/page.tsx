import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PublicShell, Uzs } from "@/components/data";
import { Badge, Card } from "@/components/ui";
import { storefront } from "@/server/services/portal";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const data = await storefront((await params).slug);
  return { title: data ? data.store.name : undefined };
}

// Public mini catalogue (PRD H-3): only when the store turned it on; prices and availability only.
export default async function StorefrontPage({ params }: Params) {
  const { slug } = await params;
  const [t, data] = await Promise.all([getTranslations("storefront"), storefront(slug)]);
  if (!data) notFound();
  const { store, items } = data;
  const groups = Map.groupBy(items, (i) => i.category ?? t("other"));

  return (
    <PublicShell kicker={t("kicker")} title={store.name} lead={[store.phone, store.address].filter(Boolean).join(" · ") || undefined}>
      {items.length === 0 && <Card>{t("empty")}</Card>}
      {[...groups].map(([category, list]) => (
        <Card key={category}>
          <h2 className="mb-3 text-[15px] font-bold">{category}</h2>
          <ul className="divide-y divide-slate-100">
            {list.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="font-semibold">
                    {i.name} {i.variant}
                  </span>
                  {i.brand && <span className="block text-xs text-slate-500">{i.brand}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Uzs value={i.price} strong />
                  <Badge tone={i.inStock ? "green" : "gray"}>{i.inStock ? t("inStock") : t("outOfStock")}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      <Card className="bg-brand-50 text-sm text-brand-900">
        {t("contact")}
        {store.telegram && (
          <>
            {" "}
            <span className="font-bold">{store.telegram}</span>
          </>
        )}
      </Card>
    </PublicShell>
  );
}
