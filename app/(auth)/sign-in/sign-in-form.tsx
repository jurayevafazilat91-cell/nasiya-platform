"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Field, Form, Submit } from "@/components/form";
import { authClient } from "@/lib/auth-client";
import { type FormState, parseForm, signInInput } from "@/lib/validation";

export function SignInForm() {
  const t = useTranslations("signIn");
  const router = useRouter();

  async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
    const parsed = parseForm(signInInput, formData);
    if (!parsed.ok) return parsed.state;
    const { error } = await authClient.signIn.email(parsed.data);
    if (error) {
      // One message for a wrong email or password, so accounts cannot be discovered here.
      const key = error.status === 429 ? "tooManyRequests" : error.status === 403 ? "emailNotVerified" : "invalidCredentials";
      return { error: key, values: parsed.values };
    }
    router.push("/app");
    router.refresh();
    return {};
  }

  return (
    <Form action={signIn}>
      <Field name="email" label={t("email")} type="email" autoComplete="email" />
      <Field name="password" label={t("password")} type="password" autoComplete="current-password" />
      <Submit>{t("submit")}</Submit>
    </Form>
  );
}
