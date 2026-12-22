import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/components/data";
import { Stagger, StaggerItem } from "@/components/motion";
import { HeroButton } from "@/components/page-hero";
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
    <PublicShell header={<TopBar />} title={t("chooseTitle")} lead={t("storesLead")} actions={<HeroButton href="/app/new">{t("newStore")}</HeroButton>}>
      <Stagger as="ul" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stores.map((store) => (
          <StaggerItem as="li" key={store.id}>
            <Link
              href={`/app/${store.slug}`}
              className="press card group flex items-center gap-4 p-5 [--press:0.98] hover:brightness-125"
            >
              <Avatar name={store.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{store.name}</span>
                <span className="block truncate font-mono text-xs text-dim">/app/{store.slug}</span>
              </span>
              <span className="btn size-9 p-0">
                <ArrowUpRight aria-hidden className="size-4 transition-transform duration-200 ease-(--ease-out) motion-safe:group-hover:rotate-45" />
              </span>
            </Link>
          </StaggerItem>
        ))}
      </Stagger>
    </PublicShell>
  );
}
