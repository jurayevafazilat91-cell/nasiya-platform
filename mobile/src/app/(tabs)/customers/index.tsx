import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useTranslations } from "use-intl";
import { formatPhone } from "@/lib/phone";
import { Icon } from "~/components/icon";
import { Txt } from "~/components/txt";
import { Badge, Empty, Mark, pullToAsk, Row, Waiting } from "~/components/ui";
import { ask } from "~/lib/api";
import { color, gap } from "~/lib/theme";

export default function Customers() {
  const t = useTranslations("customers");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  // The site is asked once the seller has stopped typing.
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), 250);
    return () => clearTimeout(timer);
  }, [typed]);
  const asked = useQuery({ queryKey: ["customers", { q }], queryFn: () => ask("customers", { q }), placeholderData: keepPreviousData });

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: { placeholder: t("searchPlaceholder"), hideWhenScrolling: false, autoCapitalize: "none", tintColor: color.brandSoft, textColor: color.text, hintTextColor: color.faint, headerIconColor: color.text, onChangeText: (e) => setTyped(e.nativeEvent.text), onCancelButtonPress: () => setTyped("") },
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel={t("add")} hitSlop={10} onPress={() => router.push("/customer-form")} style={{ padding: 7 }}>
              <Icon name="add" size={22} c={color.text} />
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={asked.data ?? []}
        keyExtractor={(c) => c.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: color.bg }}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={pullToAsk(asked, asked.isRefetching && !asked.isPlaceholderData)}
        ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: color.card, marginLeft: gap.card + 54 }} />}
        ListEmptyComponent={asked.data ? <Empty icon="people" title={t("empty")} /> : <Waiting asked={asked} />}
        renderItem={({ item: c }) => (
          <Row
            mark={<Mark name={c.fullName} />}
            title={c.fullName}
            lead={formatPhone(c.phone)}
            value={c.openAgreements > 0 && <Badge tone="blue">{String(c.openAgreements)}</Badge>}
            last={<Icon name="chevron" size={14} c={color.faint} />}
            onPress={() => router.push({ pathname: "/customer/[id]", params: { id: c.id } })}
          />
        )}
        ListFooterComponent={
          asked.data?.length ? (
            <Txt v="small" c={color.faint} style={{ textAlign: "center", padding: 18 }}>
              {t("listLead", { count: asked.data.length })}
            </Txt>
          ) : undefined
        }
      />
    </>
  );
}
