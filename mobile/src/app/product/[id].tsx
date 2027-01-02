import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "~/components/icon";
import { Sum, Txt } from "~/components/txt";
import { Badge, Button, IconMark, Page, Row, Rows, Section } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { color } from "~/lib/theme";
import { useStore } from "~/lib/use-store";

export default function ProductPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("products");
  const asked = useStore("product", { id });
  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel={t("edit")} hitSlop={10} onPress={() => router.push({ pathname: "/product-form", params: { id } })} style={{ padding: 7 }}>
              <Icon name="edit" size={20} c={color.text} />
            </Pressable>
          ),
        }}
      />
      <Page asked={asked}>{(d) => <Product d={d} />}</Page>
    </>
  );
}

function Product({ d: { product: p, variants } }: { d: Answer<"product"> }) {
  const t = useTranslations("products");
  const c = useTranslations("common");
  const facts = [p.brand, p.category, p.isSerialized && t("serialized"), p.warrantyMonths !== null && t("warrantyValue", { months: p.warrantyMonths })].filter(Boolean).join(" · ");
  return (
    <>
      <View style={{ alignItems: "center", gap: 7 }}>
        <IconMark icon={p.isSerialized ? "device" : "box"} tone={p.isActive ? "blue" : "gray"} size={72} />
        <Txt v="title" accessibilityRole="header" style={{ textAlign: "center", marginTop: 8 }}>
          {p.name}
        </Txt>
        {facts !== "" && (
          <Txt v="sub" c={color.dim} style={{ textAlign: "center" }}>
            {facts}
          </Txt>
        )}
        {!p.isActive && <View><Badge tone="gray">{c("inactive")}</Badge></View>}
      </View>
      <Section title={t("variants")}>
        <Rows>
          {variants.map((v) => (
            <Row
              key={v.id}
              title={v.name || "—"}
              lead={
                <Txt v="sub" selectable c={color.dim}>
                  {[v.sku, v.barcode].filter(Boolean).join(" · ")}
                </Txt>
              }
              value={<Sum value={v.price} c={v.isActive ? color.text : color.faint} />}
              note={
                v.isActive ? (
                  <Txt v="small" c={color.dim} style={{ fontVariant: ["tabular-nums"] }}>
                    {t("cost")}: <Sum v="small" value={v.cost} c={color.dim} />
                  </Txt>
                ) : (
                  <Badge tone="gray">{c("inactive")}</Badge>
                )
              }
              last={<Icon name="edit" size={15} c={color.faint} />}
              onPress={() => router.push({ pathname: "/variant-form", params: { productId: p.id, id: v.id } })}
            />
          ))}
        </Rows>
        <Button kind="quiet" icon="add" label={t("addVariant")} onPress={() => router.push({ pathname: "/variant-form", params: { productId: p.id } })} />
      </Section>
    </>
  );
}
