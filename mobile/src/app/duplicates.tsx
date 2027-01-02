import { router, Stack } from "expo-router";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { businessDate, formatDate } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { Txt } from "~/components/txt";
import { chevron, Empty, Mark, Page, Row, Rows, Section } from "~/components/ui";
import { color } from "~/lib/theme";
import { useStore } from "~/lib/use-store";

// Profiles with the same phone; each opens, and is merged from its own page.
export default function Duplicates() {
  const t = useTranslations("customers");
  const m = useTranslations("mobile");
  const asked = useStore("duplicates", {});
  return (
    <>
      <Stack.Screen options={{ title: t("duplicates") }} />
      <Page asked={asked}>
        {(groups) =>
          groups.length === 0 ? (
            <Empty icon="checkCircle" tone="green" title={m("noDuplicates")} />
          ) : (
            <View style={{ gap: 26 }}>
              <Txt v="sub" c={color.dim} style={{ paddingHorizontal: 4 }}>
                {t("duplicatesLead", { count: groups.length })}
              </Txt>
              {groups.map((group) => (
                <Section key={group[0].phone} title={formatPhone(group[0].phone)}>
                  <Rows>
                    {group.map((c) => (
                      <Row key={c.id} mark={<Mark name={c.fullName} />} title={c.fullName} lead={`${t("since")}: ${formatDate(businessDate(c.createdAt))}`} last={chevron} onPress={() => router.push({ pathname: "/customer/[id]", params: { id: c.id } })} />
                    ))}
                  </Rows>
                </Section>
              ))}
            </View>
          )
        }
      </Page>
    </>
  );
}
