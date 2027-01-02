import { Linking, Share, View } from "react-native";
import { useTranslations } from "use-intl";
import { inviteText } from "@/lib/reminder";
import { Txt } from "~/components/txt";
import { Badge, Button, Card, Notice, Section } from "~/components/ui";
import { type Answer, SITE } from "~/lib/api";
import { sms, sure } from "~/lib/contact";
import { useSession } from "~/lib/session";
import { color } from "~/lib/theme";
import { useAct, useAsk, useErrorText } from "~/lib/use-store";

type Props = { customer: Answer<"customer"> };

// The page where a customer sees their own agreements. Its link is shown once: the site keeps only a hash of it.
export function Portal({ customer: { id } }: Props) {
  const t = useTranslations("customers");
  const m = useTranslations("mobile");
  const { error } = useErrorText();
  const issue = useAsk("portalLink");
  const revoke = useAsk("revokePortal");
  const link = issue.data && !revoke.isSuccess ? `${SITE}${issue.data.path}` : null;
  const problem = error(issue.error ?? revoke.error);
  return (
    <Section title={t("portal")}>
      <Card>
        <Txt v="sub" c={color.dim}>
          {link ? t("portalOnce") : revoke.isSuccess ? t("portalRevoked") : t("portalLead")}
        </Txt>
        {problem && <Notice>{problem}</Notice>}
        {link && (
          <Txt v="small" selectable c={color.brandPale}>
            {link}
          </Txt>
        )}
        {link ? (
          <Button icon="send" label={m("shareLink")} onPress={() => void Share.share({ message: link }).catch(() => {})} />
        ) : (
          <Button
            kind="quiet"
            icon="link"
            label={t("portalIssue")}
            busy={issue.isPending}
            onPress={() => {
              revoke.reset();
              issue.mutate({ id });
            }}
          />
        )}
        <Button kind="danger" label={t("portalRevoke")} busy={revoke.isPending} onPress={() => sure(`${t("portalRevoke")}?`, t("deleteSubmit"), m("cancel"), () => revoke.mutate({ id }))} />
      </Card>
    </Section>
  );
}

// Connects the customer's Telegram to the store's bot: the seller sends the link, the customer opens it.
export function Telegram({ customer: { id, phone, telegram } }: Props) {
  const t = useTranslations("customers");
  const o = useTranslations("overview");
  const m = useTranslations("mobile");
  const { store } = useSession();
  const { error } = useErrorText();
  const issue = useAsk("telegramLink");
  const unlink = useAct("unlinkTelegram");
  const problem = error(issue.error ?? unlink.error);
  const invite = (send: (text: string) => void) => issue.mutate({ id }, { onSuccess: ({ path }) => send(inviteText(store?.name ?? "", path)) });
  return (
    <Section title={t("telegram")} aside={telegram && <Badge tone="green">{t("telegramLinked")}</Badge>}>
      <Card>
        {!telegram && (
          <Txt v="sub" c={color.dim}>
            {t("telegramLead")}
          </Txt>
        )}
        {problem && <Notice>{problem}</Notice>}
        {telegram ? (
          <Button kind="danger" label={t("telegramUnlink")} busy={unlink.isPending} onPress={() => sure(`${t("telegramUnlink")}?`, t("telegramUnlink"), m("cancel"), () => unlink.mutate({ id }))} />
        ) : (
          <View style={{ gap: 10 }}>
            <Button icon="send" label={t("telegramSend")} busy={issue.isPending} onPress={() => invite((text) => void Linking.openURL(`https://t.me/+${phone}?text=${encodeURIComponent(text)}`).catch(() => {}))} />
            <Button kind="quiet" icon="sms" label={o("remindSms")} disabled={issue.isPending} onPress={() => invite((text) => void sms(phone, text))} />
            <Txt v="small" c={color.faint}>
              {t("telegramSendHint")}
            </Txt>
          </View>
        )}
      </Card>
    </Section>
  );
}
