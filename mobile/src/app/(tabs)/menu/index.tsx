import SegmentedControl from "@expo/ui/community/segmented-control";
import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import { type Href, router } from "expo-router";
import { ScrollView, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon, type IconName } from "~/components/icon";
import { Txt } from "~/components/txt";
import { Card, chevron, IconMark, Mark, Row, Rows, Section } from "~/components/ui";
import { sure } from "~/lib/contact";
import { lock, openStore, setLocale, signOut, useSession } from "~/lib/session";
import { color, gap, type Tone } from "~/lib/theme";

const LANGUAGES = [
  { locale: "uz", name: "Oʻzbekcha" },
  { locale: "ru", name: "Русский" },
] as const;

const Go = ({ icon, tone, title, lead, to }: { icon: IconName; tone?: Tone; title: string; lead?: string; to: Href }) => (
  <Row mark={<IconMark icon={icon} tone={tone} />} title={title} lead={lead} last={chevron} onPress={() => router.push(to)} />
);

// Everything that has no tab of its own.
export default function Menu() {
  const nav = useTranslations("nav");
  const t = useTranslations("storeNav");
  const app = useTranslations("app");
  const a = useTranslations("assistant");
  const o = useTranslations("overview");
  const p = useTranslations("payments");
  const s = useTranslations("settings");
  const pin = useTranslations("pin");
  const m = useTranslations("mobile");
  const client = useQueryClient();
  const { name, email, store, stores, locale } = useSession();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: color.bg }} contentContainerStyle={{ paddingHorizontal: gap.screen, paddingTop: 8, paddingBottom: 40, gap: 26 }}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Mark name={name} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="heading" numberOfLines={1}>
            {name}
          </Txt>
          <Txt v="sub" c={color.dim} numberOfLines={1}>
            {email}
          </Txt>
          <Txt v="sub" c={color.brandPale} numberOfLines={1}>
            {store?.name}
          </Txt>
        </View>
      </Card>

      <Rows>
        <Go icon="ai" title="Tally AI" lead={a("open")} to="/assistant" />
        <Go icon="chart" title={t("reports")} to="/reports" />
        <Go icon="cash" tone="green" title={p("title")} to="/payments" />
        <Go icon="calendar" tone="amber" title={o("calendarTitle")} to="/calendar" />
      </Rows>

      <Section title={s("contacts")}>
        <Rows>
          <Go icon="gear" title={s("title")} to="/store-settings" />
          <Go icon="send" title={s("bot")} to="/bot" />
          {stores.length > 1 && stores.map((x) => <Row key={x.id} mark={<IconMark icon="store" tone={x.id === store?.id ? "green" : "gray"} />} title={x.name} last={x.id === store?.id && <Icon name="check" size={18} c={color.up} />} onPress={() => x.id !== store?.id && openStore(x)} />)}
          <Go icon="add" title={app("newStore")} to="/new-store" />
        </Rows>
      </Section>

      <Section title={nav("language")}>
        <SegmentedControl
          values={LANGUAGES.map((l) => l.name)}
          selectedIndex={LANGUAGES.findIndex((l) => l.locale === locale)}
          appearance="dark"
          tintColor={color.brand}
          onChange={(e) => {
            setLocale(LANGUAGES[e.nativeEvent.selectedSegmentIndex].locale);
            client.invalidateQueries();
          }}
          style={{ height: 44 }}
        />
      </Section>

      <Section title={m("account")}>
        <Rows>
          <Go icon="key" title={pin("change")} to="/change-pin" />
          <Go icon="lock" title={s("password")} to="/change-password" />
          <Row mark={<IconMark icon="lock" tone="gray" />} title={t("lock")} onPress={lock} />
          <Row mark={<IconMark icon="signOut" tone="pink" />} title={nav("signOut")} onPress={() => sure(m("signOutAsk"), nav("signOut"), m("cancel"), signOut)} />
        </Rows>
      </Section>
      <Txt v="small" c={color.faint} style={{ textAlign: "center" }}>
        Nasiya · {m("version", { version: Constants.expoConfig?.version ?? "" })}
      </Txt>
    </ScrollView>
  );
}
