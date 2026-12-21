"use client";

import { useTranslations } from "next-intl";
import { createStore } from "@/app/actions";
import { Field, Form, Submit } from "@/components/form";

export function StoreForm() {
  const t = useTranslations("signUp");
  const app = useTranslations("app");
  return (
    <Form action={createStore}>
      <Field name="storeName" label={t("storeName")} autoComplete="organization" />
      <Field name="slug" label={t("slug")} autoComplete="off" hint={t("slugHint")} />
      <Submit>{app("createSubmit")}</Submit>
    </Form>
  );
}
