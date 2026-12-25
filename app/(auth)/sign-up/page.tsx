import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { googleReady } from "@/server/auth/auth";
import { getSession } from "@/server/auth/session";
import { AuthPage } from "../auth-page";
import { SocialButtons } from "../social-buttons";
import { SignUpForm } from "./sign-up-form";

export default async function SignUpPage() {
  if (await getSession()) redirect("/app");
  const [t, nav] = await Promise.all([getTranslations("signUp"), getTranslations("nav")]);
  return (
    <AuthPage title={t("title")} lead={t("lead")} more={<SocialButtons google={googleReady} />} question={t("haveAccount")} href="/sign-in" link={nav("signIn")}>
      <SignUpForm />
    </AuthPage>
  );
}
