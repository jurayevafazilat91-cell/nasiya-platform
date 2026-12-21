import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/server/auth/session";
import { StaffSignInForm } from "./staff-sign-in-form";

// Staff accounts are per store: store address + phone + password (DECISIONS D-018).
export default async function StaffSignInPage({ searchParams }: { searchParams: Promise<{ store?: string }> }) {
  if (await getSession()) redirect("/app");
  const [t, { store }] = await Promise.all([getTranslations("staffSignIn"), searchParams]);
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-stone-600">{t("lead")}</p>
      </div>
      <StaffSignInForm store={typeof store === "string" ? store : undefined} />
      <p className="text-sm">
        <Link href="/sign-in" className="text-brand-700 underline">
          {t("ownerLink")}
        </Link>
      </p>
    </div>
  );
}
