import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PublicShell, Uzs } from "@/components/data";
import { Card } from "@/components/ui";
import { storefront } from "@/server/services/portal";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const data = await storefront((await params).slug);
  return { title: data ? data.store.name : undefined };
}

// Public mini catalogue (PRD H-3): only when the store turned it on; prices only.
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
          <h2 className="mb-3 text-[15px] font-medium">{category}</h2>
          <ul className="divide-y divide-line">
            {list.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">
                    {i.name} {i.variant}
                  </span>
                  {i.brand && <span className="block text-xs text-dim">{i.brand}</span>}
                </span>
                <span className="shrink-0">
                  <Uzs value={i.price} strong />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      <Card className="bg-brand-500/15 text-sm text-brand-300">
        {t("contact")}
        {store.telegram && (
          <>
            {" "}
            <span className="font-medium">{store.telegram}</span>
          </>
        )}
      </Card>
    </PublicShell>
  );
}
