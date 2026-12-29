import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { titled } from "@/lib/title";
import { googleReady } from "@/server/auth/auth";
import { getSession } from "@/server/auth/session";
import { AuthPage } from "../auth-page";
import { GoogleButton } from "../google-button";
import { SignInForm } from "./sign-in-form";

export const generateMetadata = titled("nav.signIn");

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reset?: string; error?: string }> }) {
  if (await getSession()) redirect("/app");
  const [t, nav, errors, { reset, error }] = await Promise.all([getTranslations("signIn"), getTranslations("nav"), getTranslations("errors"), searchParams]);
  return (
    <AuthPage title={t("title")} lead={t("lead")} more={<GoogleButton ready={googleReady} />} question={t("noAccount")} href="/sign-up" link={nav("signUp")}>
      {reset && (
        <p role="status" className="mb-3 rounded-2xl bg-brand-500/15 px-4 py-3 text-sm text-brand-200">
          {t("resetDone")}
        </p>
      )}
      {/* Google sends the visitor back here with a code; "access_denied" is their own Cancel. */}
      {error && error !== "access_denied" && (
        <p role="alert" className="mb-3 rounded-2xl bg-down/10 px-4 py-3 text-sm text-down">
          {errors(error === "account_not_linked" ? "googleNotLinked" : "googleFailed")}
        </p>
      )}
      <SignInForm />
    </AuthPage>
  );
}
