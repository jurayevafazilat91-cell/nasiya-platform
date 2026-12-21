import { getTranslations } from "next-intl/server";
import { NewPasswordForm, RequestResetForm } from "./reset-forms";

// Better Auth sends the emailed link here as ?token=…, or ?error=INVALID_TOKEN when it has expired.
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const [t, { token, error }] = await Promise.all([getTranslations("reset"), searchParams]);
  if (token) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
        <NewPasswordForm token={token} />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("requestTitle")}</h1>
        <p className="text-stone-600">{t("requestLead")}</p>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {t("invalidLink")}
        </p>
      )}
      <RequestResetForm />
    </div>
  );
}
