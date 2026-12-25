import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/server/auth/session";
import { AuthPage } from "../auth-page";
import { SocialButtons } from "../social-buttons";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await getSession()) redirect("/app");
  const [t, nav, { reset }] = await Promise.all([getTranslations("signIn"), getTranslations("nav"), searchParams]);
  return (
    <AuthPage title={t("title")} lead={t("lead")} more={<SocialButtons />} question={t("noAccount")} href="/sign-up" link={nav("signUp")}>
      {reset && (
        <p role="status" className="mb-3 rounded-2xl bg-brand-500/15 px-4 py-3 text-sm text-brand-200">
          {t("resetDone")}
        </p>
      )}
      <SignInForm />
    </AuthPage>
  );
}
