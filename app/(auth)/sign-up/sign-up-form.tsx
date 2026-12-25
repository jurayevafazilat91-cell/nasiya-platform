"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { checkSlugTaken, createStore } from "@/app/actions";
import { Field, Form, Submit } from "@/components/form";
import { authClient } from "@/lib/auth-client";
import { type FormState, parseForm, signUpInput } from "@/lib/validation";

export function SignUpForm() {
  const t = useTranslations("signUp");
  const router = useRouter();

  async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
    const parsed = parseForm(signUpInput, formData);
    if (!parsed.ok) return parsed.state;
    const { name, email, password, storeName, slug } = parsed.data;
    if (await checkSlugTaken(slug)) return { fieldErrors: { slug: "slugTaken" }, values: parsed.values };

    // Through /api/auth so the rate limiter applies.
    const { data, error } = await authClient.signUp.email({ name, email, password, callbackURL: "/app" });
    if (error) return { error: error.status === 429 ? "tooManyRequests" : "signUpFailed", values: parsed.values };
    if (!data.token) return { notice: "signUp.checkEmail" }; // email verification required first

    const store = new FormData();
    store.set("storeName", storeName);
    store.set("slug", slug);
    const result = await createStore({}, store); // redirects to the new store on success
    // Someone took the slug in the meantime: the account exists, so continue on the store form.
    if (result.fieldErrors?.slug) router.push("/app/new");
    return result;
  }

  return (
    <Form action={signUp}>
      <Field name="name" label={t("name")} autoComplete="name" />
      <Field name="email" label={t("email")} type="email" autoComplete="email" />
      <Field name="password" label={t("password")} type="password" autoComplete="new-password" hint={t("passwordHint")} />
      <Field name="storeName" label={t("storeName")} autoComplete="organization" />
      <Field name="slug" label={t("slug")} autoComplete="off" hint={t("slugHint")} />
      <Submit>{t("submit")}</Submit>
    </Form>
  );
}
