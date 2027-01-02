import { useMutation } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { Pressable, View } from "react-native";
import { useTranslations } from "use-intl";
import { CloseButton } from "~/components/close-button";
import { Field } from "~/components/field";
import { Gate } from "~/components/gate";
import { Txt } from "~/components/txt";
import { Button, buzz, Notice } from "~/components/ui";
import { createStore, signOut, useSession } from "~/lib/session";
import { color } from "~/lib/theme";
import { useForm } from "~/lib/use-form";
import { useErrorText } from "~/lib/use-store";

// One more store, or the first one of a new seller.
export default function NewStore() {
  const t = useTranslations("app");
  const u = useTranslations("signUp");
  const nav = useTranslations("nav");
  const { store, email } = useSession();
  const { formError } = useErrorText();
  const act = useMutation({
    mutationFn: (input: { storeName: string; slug: string }) => createStore(input.storeName, input.slug),
    onSuccess: () => {
      buzz("Success");
      router.dismissTo("/"); // a first store has nothing under this page to go back to
    },
    onError: () => buzz("Error"),
  });
  const { form, bind } = useForm({ storeName: "", slug: "" }, act.error);
  const problem = formError(act.error);
  return (
    <>
      <Stack.Screen options={{ headerLeft: () => <CloseButton /> }} />
      <Gate title={t("createTitle")} lead={t("createLead")}>
        <View style={{ gap: 14 }}>
          {problem && <Notice>{problem}</Notice>}
          <Field label={u("storeName")} {...bind("storeName")} autoComplete="off" autoFocus />
          <Field label={u("slug")} hint={u("slugHint")} {...bind("slug")} autoCapitalize="none" autoCorrect={false} autoComplete="off" />
          <View style={{ marginTop: 6 }}>
            <Button label={t("createSubmit")} icon="store" busy={act.isPending} onPress={() => act.mutate(form)} />
          </View>
        </View>
        {!store && (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={signOut} style={{ alignSelf: "center" }}>
            <Txt v="sub" c={color.dim} style={{ textAlign: "center" }}>
              {email} · <Txt v="sub" c={color.brandPale}>{nav("signOut")}</Txt>
            </Txt>
          </Pressable>
        )}
      </Gate>
    </>
  );
}
