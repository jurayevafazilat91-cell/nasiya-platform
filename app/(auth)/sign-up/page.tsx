import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/server/auth/session";
import { SignUpForm } from "./sign-up-form";

export default async function SignUpPage() {
  if (await getSession()) redirect("/app");
  const [t, nav] = await Promise.all([getTranslations("signUp"), getTranslations("nav")]);
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-stone-600">{t("lead")}</p>
      </div>
      <SignUpForm />
      <p className="text-sm text-stone-600">
        {t("haveAccount")}{" "}
        <Link href="/sign-in" className="text-brand-700 underline">
          {nav("signIn")}
        </Link>
      </p>
    </div>
  );
}
