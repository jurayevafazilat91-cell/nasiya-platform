import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Linking, Pressable, type TextInputInstance, View } from "react-native";
import { useTranslations } from "use-intl";
import { Field } from "~/components/field";
import { Gate } from "~/components/gate";
import { Txt } from "~/components/txt";
import { Button, buzz, Notice } from "~/components/ui";
import { SITE } from "~/lib/api";
import { signIn } from "~/lib/session";
import { color } from "~/lib/theme";
import { useErrorText } from "~/lib/use-store";

export default function SignIn() {
  const t = useTranslations("signIn");
  const nav = useTranslations("nav");
  const { formError, fieldError } = useErrorText();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const second = useRef<TextInputInstance>(null);
  const act = useMutation({ mutationFn: () => signIn(email, password), onError: () => buzz("Error") });
  const problem = formError(act.error);

  return (
    <Gate title={t("title")} lead={t("lead")}>
      <View style={{ gap: 14 }}>
        {problem && <Notice>{problem}</Notice>}
        <Field label={t("email")} value={email} onChangeText={setEmail} error={fieldError(act.error, "email")} autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" keyboardType="email-address" returnKeyType="next" onSubmitEditing={() => second.current?.focus()} submitBehavior="submit" />
        <Field ref={second} label={t("password")} value={password} onChangeText={setPassword} error={fieldError(act.error, "password")} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => act.mutate()} />
        <View style={{ marginTop: 6 }}>
          <Button label={t("submit")} busy={act.isPending} onPress={() => act.mutate()} />
        </View>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(`${SITE}/reset-password`)} style={{ alignSelf: "center", padding: 8 }}>
          <Txt v="sub" c={color.brandPale}>
            {t("forgot")}
          </Txt>
        </Pressable>
      </View>
      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(`${SITE}/sign-up`)} style={{ alignSelf: "center" }}>
        <Txt v="sub" c={color.dim} style={{ textAlign: "center" }}>
          {t("noAccount")} <Txt v="sub" c={color.brandPale}>{nav("signUp")}</Txt>
        </Txt>
      </Pressable>
    </Gate>
  );
}
