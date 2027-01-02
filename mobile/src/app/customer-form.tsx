import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { type ScrollViewInstance, View } from "react-native";
import { useTranslations } from "use-intl";
import { formatPhone } from "@/lib/phone";
import { CloseButton } from "~/components/close-button";
import { Field } from "~/components/field";
import { Txt } from "~/components/txt";
import { Button, buzz, Notice, Page, Row, Rows, Scroller, Toggle } from "~/components/ui";
import { type Answer, Refused } from "~/lib/api";
import { gap } from "~/lib/theme";
import { useAct, useErrorText, useStore } from "~/lib/use-store";

// A new customer or, with an id, the one being changed.
export default function CustomerForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <Change id={id} /> : <Form />;
}

function Change({ id }: { id: string }) {
  const asked = useStore("customer", { id });
  return asked.data ? <Form customer={asked.data} /> : <Page asked={asked}>{() => null}</Page>;
}

const phoneText = (phone: string | null | undefined) => (phone ? formatPhone(phone) : "");

function Form({ customer }: { customer?: Answer<"customer"> }) {
  const t = useTranslations("customers");
  const c = useTranslations("common");
  const { formError, fieldError } = useErrorText();
  const create = useAct("createCustomer");
  const update = useAct("updateCustomer");
  const act = customer ? update : create;
  const [form, setForm] = useState({
    fullName: customer?.fullName ?? "",
    phone: phoneText(customer?.phone),
    phone2: phoneText(customer?.phone2),
    address: customer?.address ?? "",
    notes: customer?.notes ?? "",
  });
  const [telegram, setTelegram] = useState(customer?.consent.telegram ?? false);
  const [bySms, setBySms] = useState(customer?.consent.sms ?? false);
  const [anyway, setAnyway] = useState(false);
  const page = useRef<ScrollViewInstance>(null);

  const problem = formError(act.error);
  const same = act.error instanceof Refused && act.error.code === "duplicatePhone" ? (act.error.data as { id: string; fullName: string; phone: string }[]) : [];
  const bind = (name: keyof typeof form) => ({ value: form[name], onChangeText: (value: string) => setForm((f) => ({ ...f, [name]: value })), error: fieldError(act.error, name) });

  async function submit() {
    const input = { ...form, consentTelegram: telegram ? "on" : "", consentSms: bySms ? "on" : "", confirmDuplicate: anyway ? "on" : "" };
    try {
      if (customer) await update.mutateAsync({ ...input, id: customer.id });
      else {
        const { id } = await create.mutateAsync(input);
        router.back();
        router.push({ pathname: "/customer/[id]", params: { id } });
        return buzz("Success");
      }
      buzz("Success");
      router.back();
    } catch {
      buzz("Error");
      page.current?.scrollTo({ y: 0 }); // what is wrong stands above the form
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: customer ? t("edit") : t("add"), headerLeft: () => <CloseButton /> }} />
      <Scroller ref={page} contentContainerStyle={{ padding: gap.screen, paddingBottom: 48, gap: 16 }}>
        {problem && <Notice kind={same.length ? "warn" : "error"}>{problem}</Notice>}
        {same.length > 0 && (
          <Rows>
            {[
              ...same.map((d) => <Row key={d.id} title={d.fullName} lead={formatPhone(d.phone)} onPress={() => router.replace({ pathname: "/customer/[id]", params: { id: d.id } })} />),
              <Row key="anyway" title={<Txt v="sub">{t("confirmDuplicate")}</Txt>} last={<Toggle label={t("confirmDuplicate")} on={anyway} onChange={setAnyway} />} />,
            ]}
          </Rows>
        )}
        <Field label={t("fullName")} {...bind("fullName")} autoCapitalize="words" autoComplete="off" autoFocus={!customer} />
        <Field label={t("phone")} placeholder={t("phoneHint")} {...bind("phone")} keyboardType="phone-pad" autoComplete="off" />
        <Field label={t("phone2")} {...bind("phone2")} keyboardType="phone-pad" autoComplete="off" />
        <Field label={t("address")} {...bind("address")} autoComplete="off" />
        <Field label={t("notes")} hint={t("notesHint")} {...bind("notes")} multiline />
        <Rows>
          <Row title={<Txt v="sub">{t("consentTelegram")}</Txt>} last={<Toggle label={t("consentTelegram")} on={telegram} onChange={setTelegram} />} />
          <Row title={<Txt v="sub">{t("consentSms")}</Txt>} last={<Toggle label={t("consentSms")} on={bySms} onChange={setBySms} />} />
        </Rows>
        <View style={{ marginTop: 4 }}>
          <Button label={customer ? c("save") : t("create")} busy={act.isPending} onPress={submit} />
        </View>
      </Scroller>
    </>
  );
}
