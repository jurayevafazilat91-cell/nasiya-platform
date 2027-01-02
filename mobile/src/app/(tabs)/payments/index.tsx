import { router } from "expo-router";
import { useState } from "react";
import { SectionList, View } from "react-native";
import { useTranslations } from "use-intl";
import { addDays, businessDate, formatDateTime, formatNamed } from "@/lib/dates";
import { sum } from "@/lib/money";
import { Chips } from "~/components/chips";
import { Sum, Txt } from "~/components/txt";
import { Badge, Empty, IconMark, pullToAsk, Row, Waiting } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { useSession } from "~/lib/session";
import { color, gap } from "~/lib/theme";
import { useStore } from "~/lib/use-store";

type Payment = Answer<"payments">[number];
const ICON = { cash: "cash", card: "card", transfer: "transfer", credit: "wallet" } as const;
const METHODS = ["all", "cash", "card", "transfer", "credit"] as const;
const DAYS = 30;

export default function Payments() {
  const t = useTranslations("payments");
  const c = useTranslations("common");
  const m = useTranslations("mobile");
  const o = useTranslations("overview");
  const { locale } = useSession();
  const today = businessDate();
  const asked = useStore("payments", { from: addDays(today, 1 - DAYS), to: today });
  const [method, setMethod] = useState<(typeof METHODS)[number]>("all");

  const list = (asked.data ?? []).filter((p) => method === "all" || p.method === method);
  // The newest come first, so a day is never met twice.
  const days: { day: string; data: Payment[] }[] = [];
  for (const p of list) {
    const day = businessDate(p.receivedAt);
    if (days.at(-1)?.day === day) days.at(-1)!.data.push(p);
    else days.push({ day, data: [p] });
  }
  // Money that came in: what was taken back, and what was moved from the customer's balance, did not.
  const received = (payments: Payment[]) => sum(payments.filter((p) => !p.reversed && p.method !== "credit").map((p) => p.amount));

  return (
    <SectionList
      sections={days}
      keyExtractor={(p) => p.id}
      contentInsetAdjustmentBehavior="automatic"
      stickySectionHeadersEnabled={false}
      style={{ flex: 1, backgroundColor: color.bg }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={pullToAsk(asked)}
      ListHeaderComponent={
        asked.data ? (
          <View style={{ paddingHorizontal: gap.screen, paddingTop: 6, gap: 18 }}>
            <View style={{ gap: 2, paddingHorizontal: 2 }}>
              <Txt v="sub" c={color.dim}>
                {m("days30")}
              </Txt>
              <Sum v="title" value={received(list)} />
            </View>
            <Chips items={METHODS.map((key) => ({ key, label: key === "all" ? c("all") : c(`methods.${key}`) }))} chosen={method} onChoose={setMethod} />
          </View>
        ) : undefined
      }
      ListEmptyComponent={asked.data ? <Empty icon="cash" title={t("empty")} /> : <Waiting asked={asked} />}
      renderSectionHeader={({ section }) => (
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: gap.card, paddingTop: 26, paddingBottom: 6 }}>
          <Txt v="sub" c={color.soft} style={{ fontWeight: "600" }}>
            {section.day === today ? o("todayIs", { date: formatNamed(section.day, "full", locale).replace(/, \d{4}.*$/, "") }) : formatNamed(section.day, "full", locale)}
          </Txt>
          <Sum v="sub" value={received(section.data)} c={color.dim} />
        </View>
      )}
      renderItem={({ item: p }) => (
        <Row
          mark={<IconMark icon={ICON[p.method]} tone={p.reversed ? "gray" : "green"} />}
          title={p.customerName}
          lead={`${formatDateTime(p.receivedAt).slice(-5)} · ${c(`methods.${p.method}`)} · №${p.number}`}
          value={<Sum value={p.amount} c={p.reversed ? color.faint : color.text} style={p.reversed && { textDecorationLine: "line-through" }} />}
          note={p.reversed && <Badge tone="gray">{t("reversed")}</Badge>}
          onPress={() => router.push({ pathname: "/payment/[id]", params: { id: p.id } })}
        />
      )}
    />
  );
}
