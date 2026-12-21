import { getTranslations } from "next-intl/server";
import { requireUser } from "@/server/auth/session";
import { ChangePasswordForm } from "./change-password-form";

// Store pages send members here while memberships.must_change_password is set (a temporary
// password from the owner/manager). Any signed-in user may change their password here.
export default async function ChangePasswordPage() {
  await requireUser();
  const t = await getTranslations("changePassword");
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-stone-600">{t("lead")}</p>
      </div>
      <ChangePasswordForm />
    </div>
  );
}
