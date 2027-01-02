import { randomUUID } from "expo-crypto";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { CloseButton } from "~/components/close-button";
import { Field, SumField } from "~/components/field";
import { FormPage } from "~/components/form-page";
import { AT_TILL, Methods } from "~/components/methods";
import { Txt } from "~/components/txt";
import { Page } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { color } from "~/lib/theme";
import { useForm } from "~/lib/use-form";
import { useAct, useStore } from "~/lib/use-store";

// Giving back what a customer has paid over the debt.
export default function RefundPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("customers");
  const asked = useStore("customer", { id });
  return (
    <>
      <Stack.Screen options={{ title: t("refund"), headerLeft: () => <CloseButton /> }} />
      {asked.data ? <Refund c={asked.data} /> : <Page asked={asked}>{() => null}</Page>}
    </>
  );
}

function Refund({ c }: { c: Answer<"customer"> }) {
  const t = useTranslations("customers");
  const act = useAct("refund");
  // One key for one opening of this page: pressed again after a lost answer, the money is not written off twice.
  const [idempotencyKey] = useState(randomUUID);
  const [method, setMethod] = useState<(typeof AT_TILL)[number]>("cash");
  const { form, bind, bindSum } = useForm({ amount: c.credit.toString(), reason: "" }, act.error);
  return (
    <FormPage act={act} submit={() => act.mutateAsync({ ...form, customerId: c.id, method, idempotencyKey }).then(() => router.back())} label={t("refundSubmit")} disabled={!form.amount}>
      <Txt v="sub" c={color.dim}>
        {c.fullName}. {t("refundLead")}
      </Txt>
      <SumField label={t("amount")} {...bindSum("amount")} />
      <Methods label={t("method")} items={AT_TILL} chosen={method} onChoose={setMethod} />
      <Field label={t("reason")} {...bind("reason")} />
    </FormPage>
  );
}
