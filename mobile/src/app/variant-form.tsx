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

// One more variant of a product or, with an id, the one being changed.
export default function VariantFormPage() {
  const { productId, id } = useLocalSearchParams<{ productId: string; id?: string }>();
  const t = useTranslations("products");
  const asked = useStore("product", { id: productId });
  const variant = asked.data?.variants.find((v) => v.id === id);
  return (
    <>
      <Stack.Screen options={{ title: variant ? t("editVariant", { sku: variant.sku }) : id ? "" : t("addVariant"), headerLeft: () => <CloseButton /> }} />
      {asked.data ? <VariantForm productId={productId} variant={variant} /> : <Page asked={asked}>{() => null}</Page>}
    </>
  );
}

function VariantForm({ productId, variant: v }: { productId: string; variant?: Answer<"product">["variants"][number] }) {
  const t = useTranslations("products");
  const c = useTranslations("common");
  const add = useAct("addVariant");
  const update = useAct("updateVariant");
  const act = v ? update : add;
  const { form, bind, bindSum } = useForm({ variantName: v?.name ?? "", sku: v?.sku ?? "", barcode: v?.barcode ?? "", price: v?.price.toString() ?? "", cost: v?.cost.toString() ?? "0" }, act.error);
  const [active, setActive] = useState(v?.isActive ?? true);

  async function submit() {
    const input = { ...form, cost: form.cost || "0", isActive: active ? "on" : "" };
    await (v ? update.mutateAsync({ ...input, id: v.id }) : add.mutateAsync({ ...input, productId }));
    router.back();
  }

  return (
    <FormPage act={act} submit={submit} label={v ? c("save") : t("addVariant")}>
      <Field label={t("variantName")} hint={t("variantHint")} {...bind("variantName")} autoComplete="off" autoFocus={!v} />
      <SumField label={t("price")} {...bindSum("price")} />
      <SumField label={t("cost")} {...bindSum("cost")} />
      <Field label={t("sku")} {...bind("sku")} autoCapitalize="characters" autoCorrect={false} autoComplete="off" />
      <Field label={t("barcode")} {...bind("barcode")} keyboardType="number-pad" autoComplete="off" />
      {v && (
        <Rows>
          <ToggleRow label={c("active")} on={active} onChange={setActive} />
        </Rows>
      )}
    </FormPage>
  );
}
