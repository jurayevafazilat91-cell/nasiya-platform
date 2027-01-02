import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useTranslations } from "use-intl";
import { formatUzs } from "@/lib/money";
import { Icon } from "~/components/icon";
import { Sum, Txt } from "~/components/txt";
import { Badge, Button, Empty, IconMark, Limited, pullToAsk, Row, Waiting } from "~/components/ui";
import { type Answer, ask } from "~/lib/api";
import { color, gap } from "~/lib/theme";
import { useSettled } from "~/lib/use-store";

type Product = Answer<"products">[number];

// What a product costs now: one price, or from the cheapest to the dearest variant still on sale.
function prices({ variants }: Product) {
  const active = variants.filter((v) => v.isActive);
  const all = (active.length ? active : variants).map((v) => v.price).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { least: all[0], most: all[all.length - 1] };
}

export default function Products() {
  const t = useTranslations("products");
  const c = useTranslations("common");
  const g = useTranslations("goods");
  const [typed, setTyped] = useState("");
  const q = useSettled(typed.trim());
  const asked = useQuery({ queryKey: ["products", { q }], queryFn: () => ask("products", { q }), placeholderData: keepPreviousData });

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: { placeholder: t("searchPlaceholder"), hideWhenScrolling: false, autoCapitalize: "none", tintColor: color.brandSoft, textColor: color.text, hintTextColor: color.faint, headerIconColor: color.text, onChangeText: (e) => setTyped(e.nativeEvent.text) },
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel={t("add")} hitSlop={10} onPress={() => router.push("/product-form")} style={{ padding: 7 }}>
              <Icon name="add" size={22} c={color.text} />
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={asked.data ?? []}
        keyExtractor={(p) => p.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: color.bg }}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={pullToAsk(asked, asked.isRefetching && !asked.isPlaceholderData)}
        ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: color.card, marginLeft: gap.card + 54 }} />}
        ListHeaderComponent={
          q ? undefined : (
            <View style={{ padding: gap.screen, paddingTop: 6 }}>
              <Button kind="quiet" icon="camera" label={g("button")} onPress={() => router.push("/goods")} />
            </View>
          )
        }
        ListEmptyComponent={asked.data ? <Empty icon="box" title={t("empty")} /> : <Waiting asked={asked} />}
        renderItem={({ item: p }) => {
          const { least, most } = prices(p);
          return (
            <Row
              mark={<IconMark icon={p.isSerialized ? "device" : "box"} tone={p.isActive ? "blue" : "gray"} />}
              title={p.name}
              lead={[p.brand, p.category, p.variants.length > 1 && t("listLead", { count: p.variants.length })].filter(Boolean).join(" · ")}
              value={least !== undefined && <Sum value={least} c={p.isActive ? color.text : color.faint} />}
              note={
                !p.isActive ? (
                  <Badge tone="gray">{c("inactive")}</Badge>
                ) : (
                  least !== most && (
                    <Txt v="small" c={color.dim} style={{ fontVariant: ["tabular-nums"] }}>
                      – {formatUzs(most)}
                    </Txt>
                  )
                )
              }
              onPress={() => router.push({ pathname: "/product/[id]", params: { id: p.id } })}
            />
          );
        }}
        ListFooterComponent={<Limited rows={asked.data?.length ?? 0} />}
      />
    </>
  );
}
