import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/components/data";
import { Reveal } from "@/components/motion";
import { TopBar } from "@/components/top-bar";
import { titled } from "@/lib/title";
import { requireUser } from "@/server/auth/session";
import { StoreForm } from "./store-form";

export const generateMetadata = titled("app.createTitle");

export default async function NewStorePage() {
  await requireUser();
  const t = await getTranslations("app");
  return (
    <PublicShell header={<TopBar />} title={t("createTitle")} lead={t("createLead")}>
      <Reveal delay={0.1} className="frame-light relative mx-auto max-w-md">
        <div className="card relative p-6 sm:p-8">
          <StoreForm />
        </div>
      </Reveal>
    </PublicShell>
  );
}
