import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, Stack, useFocusEffect } from "expo-router";
import { useState } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { isValidImei } from "@/lib/imei";
import { formatUzs } from "@/lib/money";
import { type Line, lineTotal, useCart } from "~/components/cart";
import { CloseButton } from "~/components/close-button";
import { Field, SumField } from "~/components/field";
import { Icon } from "~/components/icon";
import { Scan } from "~/components/scan";
import { Search } from "~/components/search";
import { Stepper } from "~/components/stepper";
import { Sum, Txt } from "~/components/txt";
import { Button, Card, Empty, Notice, Row, Rows, Scroller, tap } from "~/components/ui";
import { ask } from "~/lib/api";
import { sure } from "~/lib/contact";
import { color, gap } from "~/lib/theme";
import { useErrorText, useSettled } from "~/lib/use-store";

const typedWrong = (serial: string) => /^\d{15}$/.test(serial.trim()) && !isValidImei(serial.trim());

// The cart (USER_FLOWS 5 and 6): goods are found and added here, sold on the next page.
export default function Sell() {
  const t = useTranslations("pos");
  const o = useTranslations("overview");
  const m = useTranslations("mobile");
  const e = useTranslations("errors");
  const insets = useSafeAreaInsets();
  const { error } = useErrorText();
  const cart = useCart();
  const [q, setQ] = useState("");
  const wanted = useSettled(q.trim());
  const searching = q.trim().length >= 2;
  const found = useQuery({ queryKey: ["goods", wanted], queryFn: () => ask("goods", { q: wanted }), enabled: wanted.length >= 2, placeholderData: keepPreviousData });
  const some = cart.lines.length > 0;

  const leave = () => (some ? sure(m("leaveCart"), o("payClose"), m("cancel"), () => router.back()) : router.back());
  useFocusEffect(() => {
    if (process.env.EXPO_OS !== "android") return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => back.remove();
  });

  const missing = cart.lines.some((l) => l.isSerialized && !l.serial.trim()) ? e("serialRequired") : cart.lines.some((l) => lineTotal(l) < 0n) ? e("discountInvalid") : null;
  const wrong = cart.lines.some((l) => l.isSerialized && typedWrong(l.serial));

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <Stack.Screen options={{ title: o("newSale"), headerLeft: () => <CloseButton onPress={leave} /> }} />
      <Scroller keyboardDismissMode="on-drag" contentContainerStyle={{ padding: gap.screen, paddingTop: 8, paddingBottom: 32, gap: 14 }}>
        <Search label={t("search")} placeholder={t("searchPlaceholder")} value={q} onChange={setQ} autoFocus />
        {searching && !!found.error && <Notice>{error(found.error)!}</Notice>}
        {searching && found.data?.length === 0 && !found.isFetching && (
          <Txt v="sub" role="status" c={color.dim} style={{ textAlign: "center", padding: 14 }}>
            {t("noResults")}
          </Txt>
        )}
        {searching && !!found.data?.length && (
          <Rows>
            {found.data.map((g) => (
              <Row
                key={g.variantId}
                title={g.productName}
                lead={[g.variantName, g.sku].filter(Boolean).join(" · ")}
                value={<Sum value={BigInt(g.price)} />}
                last={<Icon name="add" size={19} c={color.brandPale} />}
                onPress={() => {
                  tap();
                  cart.add(g);
                  setQ("");
                }}
              />
            ))}
          </Rows>
        )}
        {!searching && !some && <Empty icon="cart" title={t("cartEmpty")} />}
        {!searching && cart.lines.map((l) => <CartLine key={l.key} line={l} />)}
      </Scroller>
      {some && !searching && (
        <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 4 }}>
            <Txt c={color.dim}>{t("total")}</Txt>
            <Sum v="title" value={cart.total} />
          </View>
          <Button label={t("checkout")} disabled={!!missing || wrong} onPress={() => router.push("/sell/checkout")} />
          {missing && (
            <Txt v="small" c={color.dim} style={{ textAlign: "center" }}>
              {missing}
            </Txt>
          )}
        </View>
      )}
    </View>
  );
}

function CartLine({ line: l }: { line: Line }) {
  const t = useTranslations("pos");
  const e = useTranslations("errors");
  const { changeLine, removeLine } = useCart();
  const [discounting, setDiscounting] = useState(l.discount !== "");
  return (
    <Animated.View entering={FadeIn.duration(180)} layout={LinearTransition.duration(180)}>
      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Txt v="strong">{l.label}</Txt>
            <Txt v="sub" c={color.dim} style={{ fontVariant: ["tabular-nums"] }}>
              {l.qty > 1 ? `${l.qty} × ` : ""}
              {formatUzs(l.price)} UZS
            </Txt>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t("remove")}: ${l.label}`} hitSlop={12} onPress={() => removeLine(l.key)} style={{ padding: 3 }}>
            <Icon name="trash" size={19} c={color.down} />
          </Pressable>
        </View>
        {l.isSerialized && <Field label={t("serial")} value={l.serial} onChangeText={(serial) => changeLine(l.key, { serial })} error={typedWrong(l.serial) ? e("imeiInvalid") : null} maxLength={40} last={<Scan onCode={(serial) => changeLine(l.key, { serial })} />} autoFocus={!l.serial} autoCapitalize="characters" autoCorrect={false} autoComplete="off" style={{ fontVariant: ["tabular-nums"] }} />}
        {discounting && <SumField label={t("discount")} value={l.discount} onChange={(discount) => changeLine(l.key, { discount })} error={lineTotal(l) < 0n ? e("discountInvalid") : null} autoFocus={!l.discount} />}
        {(!l.isSerialized || !discounting) && (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 28 }}>
            {l.isSerialized ? <View /> : <Stepper label={t("qty")} value={l.qty} max={1000} onChange={(qty) => changeLine(l.key, { qty })} />}
            {!discounting && (
              <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setDiscounting(true)}>
                <Txt v="sub" c={color.brandPale} style={{ fontWeight: "600" }}>
                  {t("discount")}
                </Txt>
              </Pressable>
            )}
          </View>
        )}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  foot: { gap: 12, paddingHorizontal: gap.screen, paddingTop: 14, backgroundColor: color.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderCurve: "continuous", boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.07)" },
});
