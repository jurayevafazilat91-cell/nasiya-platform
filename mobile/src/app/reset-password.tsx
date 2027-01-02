import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useTranslations } from "use-intl";
import { Field } from "~/components/field";
import { Gate } from "~/components/gate";
import { Txt } from "~/components/txt";
import { Button, buzz, Notice } from "~/components/ui";
import { ask } from "~/lib/api";
import { color } from "~/lib/theme";
import { useForm } from "~/lib/use-form";
import { useErrorText } from "~/lib/use-store";

// The letter's link opens the site, where the new password is typed.
export default function ResetPassword() {
  const t = useTranslations("reset");
  const nav = useTranslations("nav");
  const { formError } = useErrorText();
  const act = useMutation({ mutationFn: (input: { email: string }) => ask("resetPassword", input), onSuccess: () => buzz("Success"), onError: () => buzz("Error") });
  const { form, bind } = useForm({ email: "" }, act.error);
  const problem = formError(act.error);
  return (
    <Gate title={t("requestTitle")} lead={act.isSuccess ? t("sent") : t("requestLead")}>
      {!act.isSuccess && (
        <View style={{ gap: 14 }}>
          {problem && <Notice>{problem}</Notice>}
          <Field label={t("email")} {...bind("email")} autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" keyboardType="email-address" />
          <Button label={t("requestSubmit")} busy={act.isPending} onPress={() => act.mutate(form)} />
        </View>
      )}
      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.back()} style={{ alignSelf: "center" }}>
        <Txt v="sub" c={color.brandPale}>
          {nav("signIn")}
        </Txt>
      </Pressable>
    </Gate>
  );
}
