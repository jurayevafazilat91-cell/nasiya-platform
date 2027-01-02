import { router } from "expo-router";
import { useState } from "react";
import { SectionList, View } from "react-native";
import { useTranslations } from "use-intl";
import { addDays, businessDate, formatDateTime, formatNamed } from "@/lib/dates";
import { Chips } from "~/components/chips";
import { Sum, Txt } from "~/components/txt";
import { Badge, Button, Empty, IconMark, pullToAsk, Row, Waiting } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { useSession } from "~/lib/session";
import { color, gap } from "~/lib/theme";
import { SALE_TONE } from "~/lib/tones";
import { useStore } from "~/lib/use-store";

type Sale = Answer<"sales">[number];
const TYPES = ["all", "cash", "installment"] as const;
const DAYS = 30;

export default function Sales() {
  const t = useTranslations("sales");
  const c = useTranslations("common");
  const m = useTranslations("mobile");
  const o = useTranslations("overview");
  const { locale } = useSession();
  const today = businessDate();
  const asked = useStore("sales", { from: addDays(today, 1 - DAYS), to: today });
  const [type, setType] = useState<(typeof TYPES)[number]>("all");

  // The newest come first, so a day is never met twice.
  const days: { day: string; data: Sale[] }[] = [];
  for (const s of asked.data ?? []) {
    if (type !== "all" && s.type !== type) continue;
    const day = businessDate(s.createdAt);
    if (days.at(-1)?.day === day) days.at(-1)!.data.push(s);
    else days.push({ day, data: [s] });
  }

  return (
    <SectionList
      sections={days}
      keyExtractor={(s) => s.id}
      contentInsetAdjustmentBehavior="automatic"
      stickySectionHeadersEnabled={false}
      style={{ flex: 1, backgroundColor: color.bg }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={pullToAsk(asked)}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: gap.screen, paddingTop: 6, gap: 20 }}>
          <Button icon="add" label={o("newSale")} onPress={() => router.push("/sell")} />
          {asked.data && (
            <View style={{ gap: 12 }}>
              <Txt v="sub" c={color.dim} style={{ paddingHorizontal: 2 }}>
                {m("days30")}
              </Txt>
              <Chips items={TYPES.map((key) => ({ key, label: key === "all" ? c("all") : t(`types.${key}`) }))} chosen={type} onChoose={setType} />
            </View>
          )}
        </View>
      }
      ListEmptyComponent={asked.data ? <Empty icon="cart" title={t("empty")} /> : <Waiting asked={asked} />}
      renderSectionHeader={({ section }) => (
        <Txt v="sub" c={color.soft} style={{ fontWeight: "600", paddingHorizontal: gap.card, paddingTop: 26, paddingBottom: 6 }}>
          {section.day === today ? o("todayIs", { date: formatNamed(section.day, "full", locale).replace(/, \d{4}.*$/, "") }) : formatNamed(section.day, "full", locale)}
        </Txt>
      )}
      renderItem={({ item: s }) => {
        const off = s.status === "cancelled" || s.status === "returned";
        return (
          <Row
            mark={<IconMark icon={s.type === "cash" ? "cash" : "calendar"} tone={off ? "gray" : s.type === "cash" ? "green" : "blue"} />}
            title={s.customerName ?? o("walkIn")}
            lead={`${formatDateTime(s.createdAt).slice(-5)} · ${s.method ? c(`methods.${s.method}`) : t(`types.${s.type}`)} · №${s.number}`}
            value={<Sum value={s.total} c={off ? color.faint : color.text} style={off && { textDecorationLine: "line-through" }} />}
            note={s.status !== "completed" && <Badge tone={SALE_TONE[s.status]}>{t(`statuses.${s.status}`)}</Badge>}
            onPress={() => router.push({ pathname: "/sale/[id]", params: { id: s.id } })}
          />
        );
      }}
    />
  );
}
