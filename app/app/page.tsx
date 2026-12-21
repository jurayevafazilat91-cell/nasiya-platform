import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Stagger, StaggerItem } from "@/components/motion";
import { HeroButton, PageHero } from "@/components/page-hero";
import { TopBar } from "@/components/top-bar";
import { Avatar } from "@/components/ui";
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
    <>
      <TopBar />
      <main>
        <PageHero title={t("chooseTitle")} lead={t("storesLead")} actions={<HeroButton href="/app/new">{t("newStore")}</HeroButton>} />
        <Stagger as="ul" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((store) => (
            <StaggerItem as="li" key={store.id}>
              <Link
                href={`/app/${store.slug}`}
                className="group pressable flex items-center gap-4 rounded-2xl bg-white p-5 shadow-card transition-shadow duration-300 hover:shadow-lift"
              >
                <Avatar name={store.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{store.name}</span>
                  <span className="block truncate font-mono text-xs text-slate-500">/app/{store.slug}</span>
                </span>
                <span className="grid size-9 place-items-center rounded-xl border border-slate-200 transition-colors group-hover:border-ink-950 group-hover:bg-ink-950 group-hover:text-white">
                  <ArrowUpRight aria-hidden className="size-4 transition-transform duration-200 ease-(--ease-out) group-hover:rotate-45" />
                </span>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </main>
    </>
  );
}
