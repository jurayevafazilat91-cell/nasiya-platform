import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { capitalize, dayChange, DUE_AHEAD, DUE_BACK, greetingKey } from "@/lib/dashboard";
import { addDays, businessDate, formatDateTime, formatNamed } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { DueList } from "~/components/due-list";
import { Glow } from "~/components/glow";
import { Icon } from "~/components/icon";
import { Star } from "~/components/star";
import { Sum, Txt } from "~/components/txt";
import { Badge, Card, Empty, IconMark, Page, Press, Row, Rows, Section, tap } from "~/components/ui";
import { WeekBars } from "~/components/week-bars";
import type { Answer } from "~/lib/api";
import { useSession } from "~/lib/session";
import { color, gradient } from "~/lib/theme";
import { useStore } from "~/lib/use-store";

const ios = process.env.EXPO_OS === "ios";

export default function Home() {
  const t = useTranslations("overview");
  const a = useTranslations("assistant");
  const insets = useSafeAreaInsets();
  const { name, store, locale } = useSession();
  const asked = useStore("today", {});
  return (
    <>
    <Page asked={asked} contentContainerStyle={{ paddingTop: ios ? 8 : insets.top + 12 }}>
      {(d) => (
        <>
          <Glow />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4, marginBottom: -6 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="sub" c={color.dim} numberOfLines={1}>
                {store?.name} · {formatNamed(d.today, "full", locale).replace(/, \d{4}$/, "")}
              </Txt>
              <Txt v="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
                {t(`greeting.${greetingKey(new Date())}`, { name: capitalize(name.trim().split(/\s+/)[0]) })}
              </Txt>
            </View>
            <Press
              accessibilityLabel={`Tally AI. ${a("open")}`}
              onPress={() => {
                tap();
                router.push("/assistant");
              }}
            >
              <Star size={46} />
            </Press>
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

      <Section
        title={t("due")}
        aside={
          <Pressable accessibilityRole="button" accessibilityLabel={t("calendarTitle")} hitSlop={10} onPress={() => router.push("/calendar")} style={{ padding: 4 }}>
            <Icon name="calendar" size={22} c={color.brandPale} />
          </Pressable>
        }
      >
        <DueList
          agreements={d.due}
          first={addDays(d.today, -DUE_BACK)}
          today={d.today}
          empty={d.agreements > 0 ? <Empty icon="checkCircle" tone="green" title={t("allPaid")} lead={t("allPaidLead", { days: DUE_AHEAD })} /> : <Empty icon="people" title={t("noAgreements")} lead={t("noAgreementsLead")} />}
        />
      </Section>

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

      <Recent />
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

// The last things done: sales and payments of the week.
function Recent() {
  const t = useTranslations("overview");
  const s = useTranslations("sales");
  const a = useTranslations("agreements");
  const { data } = useStore("recent", {});
  if (!data) return null;
  const list = [
    ...data.sales.map((x) => ({ key: x.id, to: "/sale/[id]" as const, icon: "cart" as const, title: x.customerName ?? t("walkIn"), kind: t("sale", { number: x.number }), at: x.createdAt, amount: x.total, mark: x.status !== "completed" && s(`statuses.${x.status}`), off: x.status === "cancelled" || x.status === "returned" })),
    ...data.payments.map((x) => ({ key: x.id, to: "/payment/[id]" as const, icon: "cash" as const, title: x.customerName, kind: t("payment", { number: x.number }), at: x.receivedAt, amount: x.amount, mark: x.reversed && a("reversed"), off: x.reversed })),
  ]
    .sort((x, y) => y.at.getTime() - x.at.getTime())
    .slice(0, 5);
  return (
    <Section title={t("recent")}>
      <Rows>
        {list.length === 0 && <Empty icon="cart" title={t("recentEmpty")} />}
        {list.map((x) => (
          <Row
            key={x.key}
            mark={<IconMark icon={x.icon} tone={x.off ? "gray" : x.icon === "cash" ? "green" : "blue"} />}
            title={x.title}
            lead={`${x.kind} · ${businessDate(x.at) === businessDate() ? formatDateTime(x.at).slice(-5) : formatDateTime(x.at).slice(0, 5)}`}
            value={<Sum value={x.amount} c={x.off ? color.faint : color.text} style={x.off && { textDecorationLine: "line-through" }} />}
            note={x.mark && <Badge tone={x.off ? "gray" : "amber"}>{x.mark}</Badge>}
            onPress={() => router.push({ pathname: x.to, params: { id: x.key } })}
          />
        ))}
      </Rows>
    </Section>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 28, borderCurve: "continuous", padding: 22, gap: 6, boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 24px 50px -24px rgba(109, 64, 210, 0.9)" },
});
