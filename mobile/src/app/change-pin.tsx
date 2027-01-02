import { useMutation } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { CloseButton } from "~/components/close-button";
import { Field } from "~/components/field";
import { FormPage } from "~/components/form-page";
import { Txt } from "~/components/txt";
import { ask } from "~/lib/api";
import { SECRET } from "~/lib/secret";
import { color } from "~/lib/theme";
import { useForm } from "~/lib/use-form";

export default function ChangePin() {
  const t = useTranslations("pin");
  const act = useMutation({ mutationFn: (input: { currentPin: string; pin: string; pinAgain: string }) => ask("changePin", input) });
  const { form, bind } = useForm({ currentPin: "", pin: "", pinAgain: "" }, act.error);
  return (
    <>
      <Stack.Screen options={{ title: t("cabinet"), headerLeft: () => <CloseButton /> }} />
      <FormPage act={act} submit={() => act.mutateAsync(form).then(() => router.back())} label={t("change")}>
        <Txt v="sub" c={color.dim}>
          {t("cabinetLead")}
        </Txt>
        <Field label={t("current")} {...bind("currentPin")} {...SECRET} autoFocus />
        <Field label={t("new")} hint={t("hint")} {...bind("pin")} {...SECRET} />
        <Field label={t("again")} {...bind("pinAgain")} {...SECRET} />
      </FormPage>
    </>
  );
}
