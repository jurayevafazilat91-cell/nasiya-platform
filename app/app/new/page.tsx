import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/motion";
import { PageHero } from "@/components/page-hero";
import { TopBar } from "@/components/top-bar";
import { requireUser } from "@/server/auth/session";
import { StoreForm } from "./store-form";

export default async function NewStorePage() {
  const user = await requireUser();
  const [t, errors] = await Promise.all([getTranslations("app"), getTranslations("errors")]);
  // Staff accounts belong to one store and cannot open their own (DECISIONS D-018).
  const staff = Boolean(user.username);
  return (
    <>
      <TopBar />
      <main>
        <PageHero title={t("createTitle")} lead={staff ? undefined : t("createLead")} />
        <Reveal delay={0.1} className="mx-auto mt-4 max-w-md rounded-3xl bg-white p-6 shadow-card sm:p-8">
          {staff ? <p className="text-slate-700 text-pretty">{errors("staffNoStores")}</p> : <StoreForm />}
        </Reveal>
      </main>
    </>
  );
}
