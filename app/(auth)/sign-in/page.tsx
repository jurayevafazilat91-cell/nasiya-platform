import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/server/auth/session";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await getSession()) redirect("/app");
  const [t, nav, { reset }] = await Promise.all([getTranslations("signIn"), getTranslations("nav"), searchParams]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-medium">{t("title")}</h1>
      {reset && (
        <p role="status" className="rounded-md bg-brand-500/15 px-3 py-2 text-sm text-brand-300">
          {t("resetDone")}
        </p>
      )}
      <SignInForm />
      <p className="text-sm">
        <Link href="/sign-in/staff" className="text-brand-300 underline">
          {t("staffLink")}
        </Link>
      </p>
      <div className="flex justify-between text-sm">
        <Link href="/reset-password" className="text-brand-300 underline">
          {t("forgot")}
        </Link>
        <span className="text-dim">
          {t("noAccount")}{" "}
          <Link href="/sign-up" className="text-brand-300 underline">
            {nav("signUp")}
          </Link>
        </span>
      </div>
    </div>
  );
}
