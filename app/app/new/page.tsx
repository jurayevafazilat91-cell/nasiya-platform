import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/components/data";
import { Reveal } from "@/components/motion";
import { TopBar } from "@/components/top-bar";
import { requireUser } from "@/server/auth/session";
import { StoreForm } from "./store-form";

export default async function NewStorePage() {
  const user = await requireUser();
  const [t, errors] = await Promise.all([getTranslations("app"), getTranslations("errors")]);
  // Staff accounts belong to one store and cannot open their own (DECISIONS D-018).
  const staff = Boolean(user.username);
  return (
    <PublicShell header={<TopBar />} title={t("createTitle")} lead={staff ? undefined : t("createLead")}>
      <Reveal delay={0.1} className="frame-light relative mx-auto max-w-md">
        <div className="card relative p-6 sm:p-8">{staff ? <p className="text-soft text-pretty">{errors("staffNoStores")}</p> : <StoreForm />}</div>
      </Reveal>
    </PublicShell>
  );
}
