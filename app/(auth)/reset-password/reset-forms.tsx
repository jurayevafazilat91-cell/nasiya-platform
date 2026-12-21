"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Field, Form, Submit } from "@/components/form";
import { authClient } from "@/lib/auth-client";
import { type FormState, parseForm, resetPasswordInput, resetRequestInput } from "@/lib/validation";

export function RequestResetForm() {
  const t = useTranslations("reset");

  async function request(_prev: FormState, formData: FormData): Promise<FormState> {
    const parsed = parseForm(resetRequestInput, formData);
    if (!parsed.ok) return parsed.state;
    const { error } = await authClient.requestPasswordReset({ email: parsed.data.email, redirectTo: "/reset-password" });
    if (error?.status === 429) return { error: "tooManyRequests", values: parsed.values };
    // The same answer whether or not the account exists.
    return { notice: "reset.sent" };
  }

  return (
    <Form action={request}>
      <Field name="email" label={t("email")} type="email" autoComplete="email" />
      <Submit>{t("requestSubmit")}</Submit>
    </Form>
  );
}

export function NewPasswordForm({ token }: { token: string }) {
  const t = useTranslations("reset");
  const router = useRouter();

  async function reset(_prev: FormState, formData: FormData): Promise<FormState> {
    formData.set("token", token);
    const parsed = parseForm(resetPasswordInput, formData);
    if (!parsed.ok) return parsed.state;
    const { error } = await authClient.resetPassword({ newPassword: parsed.data.password, token });
    if (error) return { error: error.status === 429 ? "tooManyRequests" : "resetFailed" };
    router.push("/sign-in?reset=1");
    return {};
  }

  return (
    <Form action={reset}>
      <Field name="password" label={t("password")} type="password" autoComplete="new-password" />
      <Submit>{t("submit")}</Submit>
    </Form>
  );
}
