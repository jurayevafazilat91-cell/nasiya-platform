"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Field, Form, Submit } from "@/components/form";
import { authClient } from "@/lib/auth-client";
import { type FormState, parseForm, staffSignInInput, staffUsername } from "@/lib/validation";

export function StaffSignInForm({ store }: { store?: string }) {
  const t = useTranslations("staffSignIn");
  const router = useRouter();

  async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
    const parsed = parseForm(staffSignInInput, formData);
    if (!parsed.ok) return parsed.state;
    // Through /api/auth, so the sign-in rate limit applies (DECISIONS D-015).
    const { error } = await authClient.signIn.username({
      username: staffUsername(parsed.data.store, parsed.data.phone),
      password: parsed.data.password,
    });
    if (error) {
      // One message for an unknown store, phone or wrong password: nothing to discover here.
      return { error: error.status === 429 ? "tooManyRequests" : "invalidStaffCredentials", values: parsed.values };
    }
    router.push(`/app/${parsed.data.store}`);
    router.refresh();
    return {};
  }

  return (
    <Form action={signIn}>
      <Field name="store" label={t("store")} autoComplete="organization" defaultValue={store} hint={t("storeHint")} />
      <Field name="phone" label={t("phone")} type="tel" autoComplete="tel" hint={t("phoneHint")} />
      <Field name="password" label={t("password")} type="password" autoComplete="current-password" />
      <Submit>{t("submit")}</Submit>
    </Form>
  );
}
