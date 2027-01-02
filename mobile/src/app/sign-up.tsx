import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useTranslations } from "use-intl";
import { Field } from "~/components/field";
import { Gate } from "~/components/gate";
import { Txt } from "~/components/txt";
import { Button, buzz, Notice } from "~/components/ui";
import { signUp } from "~/lib/session";
import { color } from "~/lib/theme";
import { useForm } from "~/lib/use-form";
import { useErrorText } from "~/lib/use-store";

export default function SignUp() {
  const t = useTranslations("signUp");
  const nav = useTranslations("nav");
  const m = useTranslations("mobile");
  const { formError } = useErrorText();
  const act = useMutation({ mutationFn: signUp, onSuccess: () => buzz("Success"), onError: () => buzz("Error") });
  const { form, bind } = useForm({ name: "", email: "", password: "" }, act.error);
  const problem = formError(act.error);
  return (
    <Gate title={t("title")} lead={act.data === false ? t("checkEmail") : m("signUpLead")}>
      {act.data === false ? (
        <Button label={nav("signIn")} onPress={() => router.back()} />
      ) : (
        <View style={{ gap: 14 }}>
          {problem && <Notice>{problem}</Notice>}
          <Field label={t("name")} {...bind("name")} autoCapitalize="words" autoComplete="name" textContentType="name" />
          <Field label={t("email")} {...bind("email")} autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" keyboardType="email-address" />
          <Field label={t("password")} hint={t("passwordHint")} {...bind("password")} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" />
          <View style={{ marginTop: 6 }}>
            <Button label={t("submit")} busy={act.isPending} onPress={() => act.mutate(form)} />
          </View>
        </View>
      )}
      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.back()} style={{ alignSelf: "center" }}>
        <Txt v="sub" c={color.dim}>
          {t("haveAccount")} <Txt v="sub" c={color.brandPale}>{nav("signIn")}</Txt>
        </Txt>
      </Pressable>
    </Gate>
  );
}
