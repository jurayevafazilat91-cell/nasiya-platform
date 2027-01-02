import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useTranslations } from "use-intl";
import { Field } from "~/components/field";
import { Gate } from "~/components/gate";
import { Txt } from "~/components/txt";
import { Button, buzz, Notice } from "~/components/ui";
import { ask } from "~/lib/api";
import { sure } from "~/lib/contact";
import { choosePin, signOut, unlock, useSession } from "~/lib/session";
import { color } from "~/lib/theme";
import { useErrorText } from "~/lib/use-store";

// The keyboard must not suggest, correct or learn the code (D-053).
const SECRET = { secureTextEntry: true, autoCapitalize: "none", autoCorrect: false, spellCheck: false, autoComplete: "off", textContentType: "none", importantForAutofill: "no" } as const;

export default function Lock() {
  const { phase } = useSession();
  return phase === "noPin" ? <Choose /> : <Open />;
}

function Open() {
  const t = useTranslations("pin");
  const nav = useTranslations("nav");
  const m = useTranslations("mobile");
  const { email } = useSession();
  const { formError, fieldError } = useErrorText();
  const [code, setCode] = useState("");
  const open = useMutation({
    mutationFn: () => unlock(code),
    onError: () => {
      buzz("Error");
      setCode("");
    },
  });
  const forgot = useMutation({ mutationFn: () => ask("forgotPin", {}) });
  const problem = formError(open.error ?? forgot.error);

  return (
    <Gate title={t("title")} lead={t("lead")}>
      <View style={{ gap: 14 }}>
        {problem && <Notice>{problem}</Notice>}
        {forgot.isSuccess && (
          <Txt v="sub" role="status" c={color.up} style={{ textAlign: "center" }}>
            {t("sent")}
          </Txt>
        )}
        <Field label={t("code")} value={code} onChangeText={setCode} error={fieldError(open.error, "currentPin")} {...SECRET} autoFocus returnKeyType="go" onSubmitEditing={() => open.mutate()} />
        <View style={{ marginTop: 6 }}>
          <Button label={t("open")} icon="lock" busy={open.isPending} onPress={() => open.mutate()} />
        </View>
        <Pressable accessibilityRole="button" hitSlop={8} disabled={forgot.isPending} onPress={() => sure(`${t("forgotTitle")} ${t("forgotLead")}.`, t("send"), m("cancel"), () => forgot.mutate())} style={{ alignSelf: "center", padding: 8 }}>
          <Txt v="sub" c={color.brandPale}>
            {t("forgot")}
          </Txt>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={signOut} style={{ alignSelf: "center" }}>
        <Txt v="sub" c={color.dim} style={{ textAlign: "center" }}>
          {email} · <Txt v="sub" c={color.brandPale}>{nav("signOut")}</Txt>
        </Txt>
      </Pressable>
    </Gate>
  );
}

function Choose() {
  const t = useTranslations("pin");
  const { formError, fieldError } = useErrorText();
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const act = useMutation({ mutationFn: () => choosePin(pin, again), onError: () => buzz("Error") });
  const problem = formError(act.error);
  return (
    <Gate title={t("createTitle")} lead={t("createLead")}>
      <View style={{ gap: 14 }}>
        {problem && <Notice>{problem}</Notice>}
        <Field label={t("new")} hint={t("hint")} value={pin} onChangeText={setPin} error={fieldError(act.error, "pin")} {...SECRET} />
        <Field label={t("again")} value={again} onChangeText={setAgain} error={fieldError(act.error, "pinAgain")} {...SECRET} />
        <View style={{ marginTop: 6 }}>
          <Button label={t("save")} busy={act.isPending} onPress={() => act.mutate()} />
        </View>
      </View>
    </Gate>
  );
}
