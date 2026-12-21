import { getTranslations } from "next-intl/server";
import { requireUser } from "@/server/auth/session";
import { StoreForm } from "./store-form";

export default async function NewStorePage() {
  const user = await requireUser();
  const t = await getTranslations("app");
  // Staff accounts belong to one store and cannot open their own (DECISIONS D-018).
  if (user.username) {
    const errors = await getTranslations("errors");
    return <p className="mx-auto max-w-md rounded-xl border border-stone-200 bg-white p-6">{errors("staffNoStores")}</p>;
  }
  return (
    <div className="mx-auto max-w-md space-y-6 rounded-xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("createTitle")}</h1>
        <p className="text-stone-600">{t("createLead")}</p>
      </div>
      <StoreForm />
    </div>
  );
}
