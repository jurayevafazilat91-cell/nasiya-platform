import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { CALENDAR_DAYS, calendarRows, DUE_BACK, type DueState } from "@/lib/dashboard";
import { addDays, businessDate, formatDate, formatNamed, formatRange } from "@/lib/dates";
import { sum } from "@/lib/money";
import { DueList } from "~/components/due-list";
import { DueRow } from "~/components/due-row";
import { Icon } from "~/components/icon";
import { Sum, Txt } from "~/components/txt";
import { Empty, Page, Press, Rows, Section, tap } from "~/components/ui";
import { type Answer, ask } from "~/lib/api";
import { useSession } from "~/lib/session";
import { color, due, gap } from "~/lib/theme";

// Fifteen days of payments at a time, and the earlier and later ones; a touched day names who pays on it.
export default function Calendar() {
  const t = useTranslations("overview");
  const today = businessDate();
  const [first, setFirst] = useState(addDays(today, -DUE_BACK));
  const [day, setDay] = useState<string | null>(null);
  const asked = useQuery({ queryKey: ["calendar", { first }], queryFn: () => ask("calendar", { first }), placeholderData: keepPreviousData });
  const last = addDays(first, CALENDAR_DAYS - 1);
  const go = (days: number) => {
    tap();
    setDay(null);
    setFirst(addDays(first, days));
  };
  return (
    <>
      <Stack.Screen options={{ title: t("calendarTitle") }} />
      <Page asked={asked}>
        {(d) => (
          <View style={{ gap: 22, opacity: asked.isPlaceholderData ? 0.5 : 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Arrow icon="earlier" label={t("earlier")} disabled={first <= d.from} onPress={() => go(-CALENDAR_DAYS)} />
              <Txt v="heading" role="status" style={{ flex: 1, textAlign: "center", fontVariant: ["tabular-nums"] }}>
                {formatRange(first, last)}
              </Txt>
              <Arrow icon="chevron" label={t("later")} disabled={last >= d.to} onPress={() => go(CALENDAR_DAYS)} />
            </View>
            <Days key={first} d={d} first={first} chosen={day} onChoose={(next) => setDay(next === day ? null : next)} />
            {day ? (
              <OneDay d={d} day={day} first={first} />
            ) : (
              <Section title={t("due")}>
                <DueList agreements={d.agreements} first={first} today={d.today} empty={<Empty icon="calendar" title={t("noPayments")} />} />
              </Section>
            )}
          </View>
        )}
      </Page>
    </>
  );
}

const Arrow = ({ icon, label, disabled, onPress }: { icon: "earlier" | "chevron"; label: string; disabled: boolean; onPress: () => void }) => (
  <Press accessibilityLabel={label} disabled={disabled} onPress={onPress} style={styles.arrow}>
    <Icon name={icon} size={18} />
  </Press>
);

// Each payment on its own day: the one it was made on, or the one it is due on.
const barsOf = (d: Answer<"calendar">, first: string) => calendarRows(d.agreements, first, d.today).flatMap((row) => row.bars.map((main) => ({ ...row, main, day: main.paidOn ?? main.dueDate })));
const URGENT: DueState[] = ["overdue", "due", "upcoming", "paid"];

function Days({ d, first, chosen, onChoose }: { d: Answer<"calendar">; first: string; chosen: string | null; onChoose: (day: string) => void }) {
  const { locale } = useSession();
  const bars = barsOf(d, first);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentOffset={{ x: d.today >= first && d.today <= addDays(first, CALENDAR_DAYS - 1) ? 62 * (DUE_BACK - 2) : 0, y: 0 }} style={{ marginHorizontal: -gap.screen }} contentContainerStyle={{ paddingHorizontal: gap.screen, gap: 8 }}>
      {Array.from({ length: CALENDAR_DAYS }, (_, i) => addDays(first, i)).map((day) => {
        const mine = bars.filter((b) => b.day === day);
        const state = URGENT.find((s) => mine.some((b) => b.main.state === s));
        const on = day === chosen;
        return (
          <Press
            key={day}
            accessibilityLabel={`${formatDate(day)}: ${mine.length}`}
            accessibilityState={{ selected: on }}
            onPress={() => {
              tap();
              onChoose(day);
            }}
            style={[styles.day, day === d.today && { backgroundColor: color.raised }, on && styles.on]}
          >
            <Txt v="small" c={day === d.today ? color.brandPale : color.faint}>
              {formatNamed(day, "short", locale)}
            </Txt>
            <Txt v="heading" style={{ fontVariant: ["tabular-nums"] }}>
              {Number(day.slice(8))}
            </Txt>
            <View style={[styles.count, state && { backgroundColor: due[state].mark }]}>
              <Txt v="small" c={state ? due[state].onMark : color.faint} style={{ fontSize: 11, lineHeight: 15, fontWeight: "700" }}>
                {mine.length || "·"}
              </Txt>
            </View>
          </Press>
        );
      })}
    </ScrollView>
  );
}

function OneDay({ d, day, first }: { d: Answer<"calendar">; day: string; first: string }) {
  const t = useTranslations("overview");
  const { locale } = useSession();
  const rows = barsOf(d, first).filter((b) => b.day === day);
  return (
    <Section title={formatNamed(day, "full", locale).replace(/, \d{4}.*$/, "")} aside={rows.length > 0 && <Sum value={sum(rows.map((r) => r.main.amount))} c={color.dim} />}>
      <Rows>
        {rows.length === 0 && <Empty icon="calendar" title={t("nobody")} />}
        {rows.map((row) => (
          <DueRow key={`${row.id}-${row.main.seq}`} row={row} today={d.today} />
        ))}
      </Rows>
    </Section>
  );
}

const styles = StyleSheet.create({
  arrow: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: color.raised },
  day: { width: 54, alignItems: "center", gap: 3, paddingVertical: 10, borderRadius: 16, borderCurve: "continuous", backgroundColor: color.card, borderWidth: 1.5, borderColor: "transparent" },
  on: { borderColor: color.brandSoft, backgroundColor: "#6d40d22e" },
  count: { minWidth: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: "center", marginTop: 2 },
});
