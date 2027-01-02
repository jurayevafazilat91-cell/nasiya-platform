import { useMutation } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useTranslations } from "use-intl";
import type { GoodsDocument } from "@/lib/goods";
import { formatUzs, withMarkup } from "@/lib/money";
import { CloseButton } from "~/components/close-button";
import { Field, SumField } from "~/components/field";
import { PhotoButtons } from "~/components/photo-buttons";
import { Txt } from "~/components/txt";
import { Button, buzz, Card, Empty, Notice, Scroller, Toggle } from "~/components/ui";
import { type Answer, ask, Refused } from "~/lib/api";
import { color, gap } from "~/lib/theme";
import { useAct, useErrorText } from "~/lib/use-store";

// Goods read off a supplier's document (D-055): a list to look over, and one button that adds it.
export default function Goods() {
  const t = useTranslations("goods");
  const read = useMutation({ mutationFn: async (jpeg: string | null): Promise<Answer<"readGoods">> => (jpeg ? ask("readGoods", { jpeg }).catch(() => ({ error: "failed" as const })) : { error: "failed" }) });
  const said = read.data;
  const list = said && "kind" in said && said.kind === "goods" ? said : undefined;
  const other = said && !list ? ("error" in said ? said.error : "other") : undefined;
  return (
    <>
      <Stack.Screen options={{ title: t("photo"), headerLeft: () => <CloseButton /> }} />
      <Scroller contentContainerStyle={{ padding: gap.screen, paddingBottom: 48, gap: 16 }}>
        {list ? (
          <GoodsList document={list} />
        ) : (
          <>
            <Empty icon="doc" title={t("button")} lead={t("privacy")} />
            {other && <Notice kind="warn">{t(other)}</Notice>}
            <PhotoButtons busy={read.isPending} onPhoto={(jpeg) => read.mutate(jpeg)} />
            {read.isPending && (
              <View role="status" style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                <ActivityIndicator color={color.brandSoft} />
                <Txt v="sub" style={{ flex: 1 }}>
                  {t("reading")}
                </Txt>
              </View>
            )}
          </>
        )}
      </Scroller>
    </>
  );
}

// Sums are digits here. `own`: a price the markup does not change, typed here or already in the store.
type Line = Omit<GoodsDocument["rows"][number], "cost"> & { on: boolean; cost: string; own: string | null };

function GoodsList({ document }: { document: GoodsDocument }) {
  const t = useTranslations("goods");
  const p = useTranslations("products");
  const { error } = useErrorText();
  const act = useAct("addGoods");
  const [percent, setPercent] = useState("10");
  const [rows, setRows] = useState<Line[]>(() => document.rows.map((r) => ({ ...r, on: true, cost: r.cost ?? "", own: r.now })));
  const [tried, setTried] = useState(false);

  const change = (at: number, to: Partial<Line>) => setRows((now) => now.map((r, i) => (i === at ? { ...r, ...to } : r)));
  const priceOf = (r: Line) => r.own ?? (r.cost && percent ? withMarkup(BigInt(r.cost), Number(percent)).toString() : "");
  const wrong = (r: Line) => r.on && (r.product.trim().length < 2 || !r.cost || !Number(priceOf(r)));
  const chosen = rows.filter((r) => r.on);

  function submit() {
    setTried(true);
    if (chosen.some(wrong)) return buzz("Error");
    act.mutate(
      { goods: chosen.map((r) => ({ product: r.product, variant: r.variant, brand: r.brand, category: r.category, serial: r.serial, price: priceOf(r), cost: r.cost })) },
      { onSuccess: () => buzz("Success"), onError: () => buzz("Error") },
    );
  }

  if (act.data) {
    const { added, updated } = act.data;
    return (
      <Empty icon="checkCircle" tone="green" title={[added > 0 && t("added", { count: added }), updated > 0 && t("updated", { count: updated }), added + updated === 0 && t("nothing")].filter(Boolean).join(" ")}>
        <Button label={t("see")} onPress={() => router.dismissTo("/products")} />
      </Empty>
    );
  }

  const pieces = rows.every((r) => r.qty) ? rows.reduce((n, r) => n + r.qty!, 0) : 0;
  return (
    <>
      <Txt v="heading" accessibilityRole="header">
        {t("title")}
      </Txt>
      <Txt v="sub" c={color.soft}>
        {t("found", { count: rows.length, pieces })} {document.adds && document.total && t("adds", { sum: formatUzs(document.total) })} {document.vat && t("vat")}
      </Txt>
      {document.adds === false && <Notice kind="warn">{t("addsNot")}</Notice>}
      {document.foreign && <Notice kind="warn">{t("foreign")}</Notice>}
      <Field label={t("markup")} value={percent} onChangeText={(text) => setPercent(text.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" />
      {rows.map((r, i) => {
        const price = priceOf(r);
        return (
          <Card key={i} style={!r.on && { opacity: 0.5 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Txt v="small" c={color.dim} style={{ flex: 1 }}>
                {[r.category, r.qty && t("pieces", { count: r.qty }), r.serial && "IMEI / S/N"].filter(Boolean).join(" · ")}
              </Txt>
              <Toggle label={t("pick", { name: `${r.product} ${r.variant}` })} on={r.on} onChange={(on) => change(i, { on })} />
            </View>
            {/* A wrong field is red, and what to do stands above the button. A long name is seen whole: it has to be compared with the paper. */}
            <Field label={p("name")} value={r.product} onChangeText={(text) => change(i, { product: text.replace(/\n/g, " ") })} maxLength={100} multiline style={{ minHeight: 52 }} error={tried && r.on && r.product.trim().length < 2} />
            <Field label={p("variantName")} value={r.variant} onChangeText={(variant) => change(i, { variant })} maxLength={60} autoComplete="off" />
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
              <SumField label={p("cost")} value={r.cost} onChange={(cost) => change(i, { cost })} error={tried && r.on && !r.cost} style={{ flex: 1 }} />
              <SumField label={p("price")} value={price} onChange={(own) => change(i, { own })} error={tried && r.on && !Number(price)} style={{ flex: 1 }} />
            </View>
            {!r.sure && <Notice kind="warn">{t("check")}</Notice>}
            {r.now !== null && r.own === r.now && (
              <Txt v="small" c={color.dim}>
                {t("known")}
              </Txt>
            )}
            {!!r.cost && !!price && BigInt(price) < BigInt(r.cost) && <Notice kind="warn">{t("below")}</Notice>}
          </Card>
        );
      })}
      {tried && chosen.some(wrong) && <Notice>{t("missing")}</Notice>}
      {act.isError && <Notice>{act.error instanceof Refused ? error(act.error)! : t("notAdded")}</Notice>}
      <Button icon="add" label={act.isPending ? t("adding") : t("add", { count: chosen.length })} busy={act.isPending} disabled={chosen.length === 0} onPress={submit} />
    </>
  );
}
