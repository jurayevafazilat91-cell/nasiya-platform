import { getTranslations } from "next-intl/server";
import { AuthPage } from "../auth-page";
import { NewPasswordForm, RequestResetForm } from "./reset-forms";
import { titled } from "@/lib/title";

export const generateMetadata = titled("reset.requestTitle");

// Better Auth sends the emailed link here as ?token=…, or ?error=INVALID_TOKEN when it has expired.
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const [t, nav, { token, error }] = await Promise.all([getTranslations("reset"), getTranslations("nav"), searchParams]);
  const back = { href: "/sign-in", link: nav("signIn") };
  if (token) {
    return (
      <AuthPage title={t("newTitle")} {...back}>
        <NewPasswordForm token={token} />
      </AuthPage>
    );
  }
  return (
    <AuthPage title={t("requestTitle")} lead={t("requestLead")} {...back}>
      {error && (
        <p role="alert" className="mb-3 rounded-2xl bg-down/10 px-4 py-3 text-sm text-down">
          {t("invalidLink")}
        </p>
      )}
      <RequestResetForm />
    </AuthPage>
  );
}
