import { useMutation } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { CloseButton } from "~/components/close-button";
import { Field } from "~/components/field";
import { FormPage } from "~/components/form-page";
import { Txt } from "~/components/txt";
import { changePassword } from "~/lib/session";
import { color } from "~/lib/theme";
import { useForm } from "~/lib/use-form";

const SECRET = { secureTextEntry: true, autoCapitalize: "none", autoCorrect: false } as const;

export default function ChangePassword() {
  const t = useTranslations("changePassword");
  const s = useTranslations("settings");
  const act = useMutation({ mutationFn: (input: { currentPassword: string; password: string }) => changePassword(input.currentPassword, input.password) });
  const { form, bind } = useForm({ currentPassword: "", password: "" }, act.error);
  return (
    <>
      <Stack.Screen options={{ title: s("password"), headerLeft: () => <CloseButton /> }} />
      <FormPage act={act} submit={() => act.mutateAsync(form).then(() => router.back())} label={t("submit")}>
        <Txt v="sub" c={color.dim}>
          {s("passwordLead")}
        </Txt>
        <Field label={t("current")} {...bind("currentPassword")} {...SECRET} autoComplete="current-password" textContentType="password" autoFocus />
        <Field label={t("new")} hint={t("hint")} {...bind("password")} {...SECRET} autoComplete="new-password" textContentType="newPassword" />
      </FormPage>
    </>
  );
}
