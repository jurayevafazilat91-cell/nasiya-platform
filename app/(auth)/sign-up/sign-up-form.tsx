"use client";

import { Link as LinkIcon, Lock, Mail, Store, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { checkSlugTaken, createStore } from "@/app/actions";
import { Form, PillField, Submit } from "@/components/form";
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
    <Form action={signUp} className="space-y-3">
      <PillField name="name" label={t("name")} icon={UserRound} autoComplete="name" />
      <PillField name="email" label={t("email")} icon={Mail} type="email" autoComplete="email" />
      <PillField name="password" label={t("password")} icon={Lock} type="password" autoComplete="new-password" hint={t("passwordHint")} />
      <PillField name="storeName" label={t("storeName")} icon={Store} autoComplete="organization" />
      <PillField name="slug" label={t("slug")} icon={LinkIcon} autoComplete="off" hint={t("slugHint")} />
      <Submit>{t("submit")}</Submit>
    </Form>
  );
}
