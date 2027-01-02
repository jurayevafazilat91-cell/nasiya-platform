import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { calendarRows, capitalize, dayChange, DUE_AHEAD, DUE_BACK, DUE_STATES, type DueState, greetingKey } from "@/lib/dashboard";
import { addDays, formatNamed } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { Chips } from "~/components/chips";
import { DueRow } from "~/components/due-row";
import { Glow } from "~/components/glow";
import { Icon } from "~/components/icon";
import { Sum, Txt } from "~/components/txt";
import { Card, Empty, IconMark, Page, Row, Rows, Section } from "~/components/ui";
import { WeekBars } from "~/components/week-bars";
import type { Answer } from "~/lib/api";
import { useSession } from "~/lib/session";
import { color, due, gradient } from "~/lib/theme";
import { useStore } from "~/lib/use-store";

const ios = process.env.EXPO_OS === "ios";

export default function Home() {
  const t = useTranslations("overview");
  const insets = useSafeAreaInsets();
  const { name, store, locale } = useSession();
  const asked = useStore("today", {});
  return (
    <>
    <Page asked={asked} contentContainerStyle={{ paddingTop: ios ? 8 : insets.top + 12 }}>
      {(d) => (
        <>
          <Glow />
          <View style={{ gap: 2, paddingHorizontal: 4, marginBottom: -6 }}>
            <Txt v="sub" c={color.dim}>
              {store?.name} · {formatNamed(d.today, "full", locale).replace(/, \d{4}$/, "")}
            </Txt>
            <Txt v="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
              {t(`greeting.${greetingKey(new Date())}`, { name: capitalize(name.trim().split(/\s+/)[0]) })}
            </Txt>
          </View>
          <Today d={d} />
        </>
      )}
    </Page>
    {/* There is no bar here, so what is scrolled up goes dark under the clock. */}
    <View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + 14 }, gradient("linear-gradient(180deg, #0a090d 45%, rgba(10, 9, 13, 0))")]} />
    </>
  );
}

function Today({ d }: { d: Answer<"today"> }) {
  const t = useTranslations("overview");
  const late = d.overdue > 0n;
  const change = d.salesCount > 0 ? dayChange(d.week.at(-2)!.total, d.salesTotal) : null;
  return (
    <>
      <View style={[styles.hero, gradient("linear-gradient(140deg, #7a4be0, #5633a8 48%, #322653)")]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Txt v="sub" c={color.brandPale} style={{ fontWeight: "600" }}>
            {late ? t("overdue") : t("allPaid")}
          </Txt>
          <Icon name={late ? "warning" : "checkCircle"} size={15} c={late ? "#ffd49b" : "#7fe3bd"} />
        </View>
        <Sum v="hero" value={late ? d.overdue : d.receivable} />
        <Txt v="sub" c={color.brandPale} style={{ fontVariant: ["tabular-nums"] }}>
          {late ? t("overdueCaption", { sum: `${formatUzs(d.receivable)} UZS` }) : t("allPaidLead", { days: DUE_AHEAD })}
        </Txt>
      </View>

      <View style={{ flexDirection: "row", gap: 12, marginTop: -12 }}>
        <Figure title={t("collectedToday")} caption={t("collectedTodayCaption")} value={d.collected} />
        <Figure title={t("cashToday")} caption={t("cashTodayCaption")} value={d.cash} />
      </View>

      {d.pendingAgreements.length > 0 && (
        <Section title={t("pendingAgreements", { count: d.pendingAgreements.length })}>
          <Rows>
            {d.pendingAgreements.map((a) => (
              <Row key={a.id} mark={<IconMark icon="warning" tone="amber" />} title={a.customerName} lead={`№${a.number}`} last={<Icon name="chevron" size={14} c={color.faint} />} onPress={() => router.push({ pathname: "/agreement/[id]", params: { id: a.id } })} />
            ))}
          </Rows>
        </Section>
      )}

      <DueList d={d} />

      <Card style={{ gap: 16 }}>
        <WeekBars week={d.week} label={t("salesToday")} />
        <Txt v="small" c={color.faint}>
          {t("week")}
          {change !== null && (
            <Txt v="small" c={change >= 0 ? color.up : color.down}>
              {"  "}
              {change >= 0 ? "+" : "−"}
              {Math.abs(change)}% {t("vsYesterday").toLowerCase()}
            </Txt>
          )}
        </Txt>
      </Card>
    </>
  );
}

const Figure = ({ title, caption, value }: { title: string; caption: string; value: bigint }) => (
  <Card style={{ flex: 1, gap: 5, padding: 16 }}>
    <Txt v="small" c={color.dim} numberOfLines={1}>
      {title}
    </Txt>
    <Sum v="figure" value={value} />
    <Txt v="small" c={color.faint} numberOfLines={2}>
      {caption}
    </Txt>
  </Card>
);

const STEP = 8;

function DueList({ d }: { d: Answer<"today"> }) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  const names: Record<DueState, string> = { overdue: status("overdue"), due: status("due"), upcoming: status("upcoming"), paid: status("paid") };
  const rows = calendarRows(d.due, addDays(d.today, -DUE_BACK), d.today);
  const count = (state: DueState) => rows.filter((r) => r.main.state === state).length;
  const states = DUE_STATES.filter(count);
  const [picked, setPicked] = useState<DueState>("overdue");
  const [limit, setLimit] = useState(STEP);
  const chosen = states.includes(picked) ? picked : states[0];
  const list = rows.filter((r) => r.main.state === chosen);

  if (!chosen)
    return (
      <Section title={t("due")}>
        <Card>{d.agreements > 0 ? <Empty icon="checkCircle" tone="green" title={t("allPaid")} lead={t("allPaidLead", { days: DUE_AHEAD })} /> : <Empty icon="people" title={t("noAgreements")} lead={t("noAgreementsLead")} />}</Card>
      </Section>
    );
  return (
    <Section title={t("due")}>
      <Chips
        items={states.map((key) => ({ key, label: names[key], count: count(key), dot: key === "paid" ? color.up : due[key].mark }))}
        chosen={chosen}
        onChoose={(key) => {
          setPicked(key);
          setLimit(STEP);
        }}
      />
      <Rows>
        {list.slice(0, limit).map((row) => (
          <DueRow key={row.id} row={row} today={d.today} />
        ))}
        {list.length > limit && (
          <Pressable key="more" accessibilityRole="button" onPress={() => setLimit(limit + 25)} style={{ alignItems: "center", padding: 15 }}>
            <Txt v="sub" c={color.brandPale} style={{ fontWeight: "600" }}>
              {t("more", { count: list.length - limit })}
            </Txt>
          </Pressable>
        )}
      </Rows>
    </Section>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 28, borderCurve: "continuous", padding: 22, gap: 6, boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 24px 50px -24px rgba(109, 64, 210, 0.9)" },
});
