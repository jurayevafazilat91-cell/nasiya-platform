import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/server/auth/session";
import { listMyTenants } from "@/server/services/tenancy";

// Sends the user to their store, or lets them choose when they belong to several.
export default async function AppHome() {
  const user = await requireUser();
  const stores = await listMyTenants(user.id);
  if (stores.length === 0) redirect("/app/new");
  if (stores.length === 1) redirect(`/app/${stores[0].slug}`);

  const t = await getTranslations("app");
  return (
    <section className="max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">{t("chooseTitle")}</h1>
      <ul className="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
        {stores.map((store) => (
          <li key={store.id}>
            <Link href={`/app/${store.slug}`} className="block px-4 py-3 hover:bg-stone-50">
              {store.name}
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/app/new" className="text-sm text-brand-700 underline">
        {t("newStore")}
      </Link>
    </section>
  );
}
