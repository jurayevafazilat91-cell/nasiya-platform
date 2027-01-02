import { Stack } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { useTranslations } from "use-intl";
import { Field } from "~/components/field";
import { Txt } from "~/components/txt";
import { Badge, Button, buzz, Card, chevron, IconMark, Notice, Page, Row, Rows, Section } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { sure } from "~/lib/contact";
import { SECRET } from "~/lib/secret";
import { color } from "~/lib/theme";
import { useAct, useAsk, useErrorText, useStore } from "~/lib/use-store";

const open = (url: string) => void Linking.openURL(url).catch(() => {});
const felt = { onSuccess: () => buzz("Success"), onError: () => buzz("Error") };

// The store's own Telegram bot.
export default function Bot() {
  const t = useTranslations("settings");
  const asked = useStore("settings", {});
  return (
    <>
      <Stack.Screen options={{ title: t("bot") }} />
      <Page asked={asked}>
        {(s) => (
          <>
            <Txt v="sub" c={color.dim} style={{ paddingHorizontal: 4 }}>
              {t("botLead")}
            </Txt>
            {s.bot ? <Connected bot={s.bot} reminders={s.reminders} /> : <Connect />}
          </>
        )}
      </Page>
    </>
  );
}

function Connect() {
  const t = useTranslations("settings");
  const { formError, fieldError } = useErrorText();
  const act = useAct("connectBot");
  const [botToken, setToken] = useState("");
  const problem = formError(act.error);
  return (
    <>
      <Rows>
        {([1, 2, 3] as const).map((step) => (
          <Row key={step} mark={<IconMark icon={step === 1 ? "send" : step === 2 ? "store" : "key"} />} title={<Txt v="sub">{t(`botStep${step}`)}</Txt>} last={step === 1 && chevron} onPress={step === 1 ? () => open("https://t.me/BotFather") : undefined} />
        ))}
      </Rows>
      {problem && <Notice>{problem}</Notice>}
      <Field label={t("botToken")} value={botToken} onChangeText={setToken} {...SECRET} error={fieldError(act.error, "botToken")} />
      <Button icon="link" label={t("botConnect")} busy={act.isPending} disabled={!botToken.trim()} onPress={() => act.mutate({ botToken }, felt)} />
    </>
  );
}

function Connected({ bot, reminders }: { bot: NonNullable<Answer<"settings">["bot"]>; reminders: boolean }) {
  const t = useTranslations("settings");
  const c = useTranslations("customers");
  const m = useTranslations("mobile");
  const { error } = useErrorText();
  const link = useAsk("telegramLink");
  const stop = useAct("unlinkTelegram");
  const off = useAct("disconnectBot");
  const problem = error(link.error ?? stop.error ?? off.error);
  return (
    <>
      <Rows>
        <Row mark={<IconMark icon="send" tone="green" />} title={`@${bot.username}`} lead={t("botConnected")} last={chevron} onPress={() => open(`https://t.me/${bot.username}`)} />
      </Rows>
      {!reminders && <Notice kind="warn">{m("remindersOff")}</Notice>}
      {problem && <Notice>{problem}</Notice>}
      <Section title={t("botList")} aside={bot.sellerLinked && <Badge tone="green">{c("telegramLinked")}</Badge>}>
        <Card>
          <Txt v="sub" c={color.dim}>
            {t(bot.sellerLinked ? "botListOn" : "botListLead")}
          </Txt>
          {bot.sellerLinked ? (
            <Button kind="danger" label={t("botListStop")} busy={stop.isPending} onPress={() => sure(`${t("botListStop")}?`, t("botListStop"), m("cancel"), () => stop.mutate({}, felt))} />
          ) : (
            <Button icon="send" label={c("telegramOpen")} busy={link.isPending} onPress={() => link.mutate({}, { onSuccess: ({ path }) => open(path) })} />
          )}
        </Card>
      </Section>
      <View>
        <Button kind="danger" label={t("botDisconnect")} busy={off.isPending} onPress={() => sure(`${t("botDisconnect")}?`, t("botDisconnect"), m("cancel"), () => off.mutate({}, felt))} />
      </View>
    </>
  );
}
