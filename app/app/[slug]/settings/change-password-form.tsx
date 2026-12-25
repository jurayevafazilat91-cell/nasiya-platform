"use client";

import { useTranslations } from "next-intl";
import { Field, Form, Submit } from "@/components/form";
import { authClient } from "@/lib/auth-client";
import { changePasswordInput, type FormState, parseForm } from "@/lib/validation";

export function ChangePasswordForm() {
  const t = useTranslations("changePassword");

  async function change(_prev: FormState, formData: FormData): Promise<FormState> {
    const parsed = parseForm(changePasswordInput, formData);
    if (!parsed.ok) return parsed.state;
    if (parsed.data.password === parsed.data.currentPassword) return { fieldErrors: { password: "samePassword" } };
    // Through /api/auth, which is rate-limited. Other devices are signed out.
    const { error } = await authClient.changePassword({
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.password,
      revokeOtherSessions: true,
    });
    if (error?.code === "CREDENTIAL_ACCOUNT_NOT_FOUND") return { error: "noPassword" }; // came with Google
    if (error) return { error: error.status === 429 ? "tooManyRequests" : "wrongPassword" };
    return { notice: "changePassword.done" };
  }

  return (
    <Form action={change}>
      <Field name="currentPassword" label={t("current")} type="password" autoComplete="current-password" />
      <Field name="password" label={t("new")} type="password" autoComplete="new-password" hint={t("hint")} />
      <Submit>{t("submit")}</Submit>
    </Form>
  );
}
