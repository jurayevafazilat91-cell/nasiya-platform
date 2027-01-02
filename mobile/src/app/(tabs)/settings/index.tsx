import SegmentedControl from "@expo/ui/community/segmented-control";
import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Linking, ScrollView, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "~/components/icon";
import { Txt } from "~/components/txt";
import { Card, IconMark, Mark, Row, Rows, Section } from "~/components/ui";
import { SITE } from "~/lib/api";
import { sure } from "~/lib/contact";
import { lock, openStore, setLocale, signOut, useSession } from "~/lib/session";
import { color, gap } from "~/lib/theme";

const LANGUAGES = [
  { locale: "uz", name: "Oʻzbekcha" },
  { locale: "ru", name: "Русский" },
] as const;

export default function Settings() {
  const nav = useTranslations("nav");
  const s = useTranslations("storeNav");
  const app = useTranslations("app");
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

      {stores.length > 1 && (
        <Section title={app("chooseTitle")}>
          <Rows>
            {stores.map((x) => (
              <Row key={x.id} mark={<IconMark icon="store" />} title={x.name} last={x.id === store?.id && <Icon name="check" size={18} c={color.up} />} onPress={() => x.id !== store?.id && openStore(x)} />
            ))}
          </Rows>
        </Section>
      )}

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

      <Section title={m("elsewhere")}>
        <Rows>{[<Row key="site" mark={<IconMark icon="globe" />} title={m("openSite")} lead={<Txt v="sub" c={color.dim}>{m("elsewhereLead")}</Txt>} last={<Icon name="chevron" size={14} c={color.faint} />} onPress={() => Linking.openURL(`${SITE}/app/${store?.slug ?? ""}`)} />]}</Rows>
      </Section>

      <Rows>
        <Row mark={<IconMark icon="lock" />} title={s("lock")} onPress={lock} />
        <Row mark={<IconMark icon="signOut" tone="pink" />} title={nav("signOut")} onPress={() => sure(m("signOutAsk"), nav("signOut"), m("cancel"), signOut)} />
      </Rows>
      <Txt v="small" c={color.faint} style={{ textAlign: "center" }}>
        Nasiya · {m("version", { version: Constants.expoConfig?.version ?? "" })}
      </Txt>
    </ScrollView>
  );
}
