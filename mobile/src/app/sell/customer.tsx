import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { FlatList, View } from "react-native";
import { useTranslations } from "use-intl";
import { formatPhone } from "@/lib/phone";
import { useCart } from "~/components/cart";
import { Search } from "~/components/search";
import { Badge, Button, Empty, Mark, Row, tap, Waiting } from "~/components/ui";
import { ask } from "~/lib/api";
import { color, gap } from "~/lib/theme";
import { useSettled } from "~/lib/use-store";

// Who is buying.
export default function PickCustomer() {
  const t = useTranslations("pos");
  const c = useTranslations("customers");
  const cart = useCart();
  const [typed, setTyped] = useState("");
  const q = useSettled(typed.trim());
  const asked = useQuery({ queryKey: ["customers", { q }], queryFn: () => ask("customers", { q }), placeholderData: keepPreviousData });
  return (
    <>
      <Stack.Screen options={{ title: t("customer") }} />
      <View style={{ paddingHorizontal: gap.screen, paddingTop: 8, paddingBottom: 12, gap: 10, backgroundColor: color.bg }}>
        <Search label={t("customer")} placeholder={t("customerPlaceholder")} value={typed} onChange={setTyped} autoFocus />
        <Button kind="quiet" icon="add" label={c("add")} onPress={() => router.push("/sell/new-customer")} />
      </View>
      <FlatList
        data={asked.data ?? []}
        keyExtractor={(x) => x.id}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        style={{ flex: 1, backgroundColor: color.bg }}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListEmptyComponent={asked.data ? <Empty icon="people" title={c("empty")} /> : <Waiting asked={asked} />}
        renderItem={({ item: x }) => (
          <Row
            mark={<Mark name={x.fullName} />}
            title={x.fullName}
            lead={formatPhone(x.phone)}
            value={x.openAgreements > 0 && <Badge tone="blue">{String(x.openAgreements)}</Badge>}
            onPress={() => {
              tap();
              cart.change({ customer: { id: x.id, fullName: x.fullName, phone: formatPhone(x.phone) } });
              router.back();
            }}
          />
        )}
      />
    </>
  );
}
