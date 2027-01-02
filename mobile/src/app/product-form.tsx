import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { CloseButton } from "~/components/close-button";
import { Field, SumField } from "~/components/field";
import { FormPage } from "~/components/form-page";
import { Page, Rows, ToggleRow } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { useForm } from "~/lib/use-form";
import { useAct, useStore } from "~/lib/use-store";

// A new product with its first variant or, with an id, the one being changed.
export default function ProductFormPage() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const t = useTranslations("products");
  return (
    <>
      <Stack.Screen options={{ title: id ? t("edit") : t("add"), headerLeft: () => <CloseButton /> }} />
      {id ? <Change id={id} /> : <ProductForm />}
    </>
  );
}

function Change({ id }: { id: string }) {
  const asked = useStore("product", { id });
  return asked.data ? <ProductForm product={asked.data.product} /> : <Page asked={asked}>{() => null}</Page>;
}

function ProductForm({ product: p }: { product?: Answer<"product">["product"] }) {
  const t = useTranslations("products");
  const c = useTranslations("common");
  const create = useAct("createProduct");
  const update = useAct("updateProduct");
  const act = p ? update : create;
  const { form, bind, bindSum } = useForm(
    { productName: p?.name ?? "", brand: p?.brand ?? "", category: p?.category ?? "", warrantyMonths: p?.warrantyMonths?.toString() ?? "", variantName: "", sku: "", barcode: "", price: "", cost: "0" },
    act.error,
  );
  const [serialized, setSerialized] = useState(p?.isSerialized ?? false);
  const [active, setActive] = useState(p?.isActive ?? true);

  async function submit() {
    const input = { ...form, cost: form.cost || "0", isSerialized: serialized ? "on" : "" };
    if (p) {
      await update.mutateAsync({ ...input, id: p.id, isActive: active ? "on" : "" });
      return router.back();
    }
    const { id } = await create.mutateAsync(input);
    router.back();
    router.push({ pathname: "/product/[id]", params: { id } });
  }

  return (
    <FormPage act={act} submit={submit} label={p ? c("save") : t("create")}>
      <Field label={t("name")} {...bind("productName")} autoComplete="off" autoFocus={!p} />
      <Field label={t("brand")} {...bind("brand")} autoComplete="off" />
      <Field label={t("category")} {...bind("category")} autoComplete="off" />
      {!p && (
        <>
          <Field label={t("variantName")} hint={t("variantHint")} {...bind("variantName")} autoComplete="off" />
          <SumField label={t("price")} {...bindSum("price")} />
          <SumField label={t("cost")} {...bindSum("cost")} />
          <Field label={t("sku")} {...bind("sku")} autoCapitalize="characters" autoCorrect={false} autoComplete="off" />
          <Field label={t("barcode")} {...bind("barcode")} keyboardType="number-pad" autoComplete="off" />
        </>
      )}
      <Field label={t("warranty")} {...bind("warrantyMonths")} keyboardType="number-pad" maxLength={3} />
      <Rows>
        <ToggleRow label={t("serializedLabel")} on={serialized} onChange={setSerialized} />
        {p && <ToggleRow label={c("active")} on={active} onChange={setActive} />}
      </Rows>
    </FormPage>
  );
}
