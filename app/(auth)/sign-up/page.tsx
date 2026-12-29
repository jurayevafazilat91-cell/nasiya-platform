import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { titled } from "@/lib/title";
import { googleReady } from "@/server/auth/auth";
import { getSession } from "@/server/auth/session";
import { AuthPage } from "../auth-page";
import { GoogleButton } from "../google-button";
import { SignUpForm } from "./sign-up-form";

export const generateMetadata = titled("nav.signUp");

export default async function SignUpPage() {
  if (await getSession()) redirect("/app");
  const [t, nav] = await Promise.all([getTranslations("signUp"), getTranslations("nav")]);
  return (
    <AuthPage title={t("title")} lead={t("lead")} more={<GoogleButton ready={googleReady} />} question={t("haveAccount")} href="/sign-in" link={nav("signIn")}>
      <SignUpForm />
    </AuthPage>
  );
}
