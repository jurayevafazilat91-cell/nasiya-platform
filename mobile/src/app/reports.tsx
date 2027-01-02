import SegmentedControl from "@expo/ui/community/segmented-control";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { AGING, agingOf } from "@/lib/dashboard";
import { businessDate, formatDate, formatRange } from "@/lib/dates";
import { REGISTRY } from "@/lib/installments";
import { formatUzs, percent, share, sum } from "@/lib/money";
import { reminderText } from "@/lib/reminder";
import { Icon } from "~/components/icon";
import { Period, usePeriod } from "~/components/period";
import { Progress } from "~/components/progress";
import { Sum, Txt } from "~/components/txt";
import { Badge, Button, Card, Empty, Mark, Notice, Page, Row, Rows, Section } from "~/components/ui";
import { WeekBars } from "~/components/week-bars";
import { type Answer, type Ask, ask, Refused } from "~/lib/api";
import { shareCsv } from "~/lib/paper";
import { useSession } from "~/lib/session";
import { color } from "~/lib/theme";
import { useRemind } from "~/lib/use-remind";
import { useErrorText, useStore } from "~/lib/use-store";

const TABS = ["sales", "payments", "debt"] as const;
type Tab = (typeof TABS)[number];
type Span = ReturnType<typeof usePeriod>;
const DAYS = 14; // bars of the chart

// What was sold, what was paid and who owes. The debt is always as of today.
export default function Reports() {
  const t = useTranslations("reports");
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab ?? "sales");
  const period = usePeriod();
  const head = (
    <View style={{ gap: 16 }}>
      <SegmentedControl values={TABS.map((x) => t(`tab.${x}`))} selectedIndex={TABS.indexOf(tab)} appearance="dark" tintColor={color.brand} onChange={(e) => setTab(TABS[e.nativeEvent.selectedSegmentIndex])} style={{ height: 44 }} />
      {tab !== "debt" && <Period period={period} />}
    </View>
  );
  return (
    <>
      <Stack.Screen options={{ title: t("title") }} />
      {tab === "sales" && <Sales head={head} period={period} />}
      {tab === "payments" && <Payments head={head} period={period} />}
      {tab === "debt" && <Debt head={head} />}
    </>
  );
}

function useReport<K extends "salesReport" | "paymentsReport">(op: K, { from, to }: Span) {
  return useQuery({ queryKey: [op, { from, to }], queryFn: () => ask(op, { from, to } as Ask<K>), placeholderData: keepPreviousData });
}

function Sales({ head, period }: { head: ReactNode; period: Span }) {
  const t = useTranslations("reports");
  const s = useTranslations("sales");
  const asked = useReport("salesReport", period);
  return (
    <Page asked={asked} head={head}>
      {(r) => {
        const typeOf = (type: "installment" | "cash") => r.byType.find((x) => x.type === type) ?? { count: 0, total: 0n };
        const sold = sum(r.byType.map((x) => x.total));
        const lately = r.byDay.slice(-DAYS);
        return (
          <View style={[{ gap: 26 }, asked.isPlaceholderData && { opacity: 0.5 }]}>
            <View style={styles.stats}>
              <Stat wide label={t("net")} value={r.net} note={r.subtotal > 0n ? `${share(r.net, r.subtotal)}%` : undefined} />
              <Stat label={t("margin")} value={r.margin} c={r.margin > 0n ? color.up : r.margin < 0n ? color.down : undefined} note={r.revenue > 0n ? t("marginNote", { percent: `${r.margin > 0n ? "+" : ""}${share(r.margin, r.revenue)}` }) : undefined} />
              <Stat label={t("gross")} value={r.subtotal} note={`${t("saleCount", { count: r.count })}, ${t("countNote", { count: typeOf("installment").count })}`} />
              <Stat label={t("discounts")} value={r.discount} />
              <Stat label={t("returned")} value={r.returned} />
            </View>
            {r.count > 0 && lately.length > 1 && (
              <Section title={t("byDay")}>
                <Card style={{ gap: 14 }}>
                  <WeekBars key={`${lately[0].day} ${lately.length}`} week={lately} label={formatDate(lately.at(-1)!.day)} name={lately.length > 7 ? (day) => day.slice(8) : undefined} />
                </Card>
              </Section>
            )}
            {r.count > 0 && (
              <Section title={t("byType")}>
                <Parts whole={sold} items={(["installment", "cash"] as const).map((type) => ({ label: s(`types.${type}`), note: t("saleCount", { count: typeOf(type).count }), value: typeOf(type).total }))} />
              </Section>
            )}
            {r.topProducts.length > 0 && (
              <Section title={t("topProducts")}>
                <Parts whole={r.revenue} items={r.topProducts.map((p) => ({ label: `${p.name} ${p.variant}`.trim(), note: `${t("pieces", { count: p.qty })} · ${t("margin")}: ${formatUzs(p.margin)}`, value: p.revenue }))} />
              </Section>
            )}
            <Registry quarters={r.quarters} />
            <Export period={period} />
          </View>
        );
      }}
    </Page>
  );
}

function Payments({ head, period }: { head: ReactNode; period: Span }) {
  const t = useTranslations("reports");
  const c = useTranslations("common");
  const p = useTranslations("payments");
  const asked = useReport("paymentsReport", period);
  return (
    <Page asked={asked} head={head}>
      {(r) => {
        const methods = (list: typeof r.byMethod) => list.map((m) => ({ label: c(`methods.${m.method}`), value: m.total }));
        const unreconciled = r.listed.unreconciled;
        return (
          <View style={[{ gap: 26 }, asked.isPlaceholderData && { opacity: 0.5 }]}>
            <View style={styles.stats}>
              <Stat wide label={t("collected")} value={r.total} note={t("collectedLead")} />
              <Stat label={t("reversedPayments", { count: r.reversed.count })} value={r.reversed.total} />
              <Stat label={t("refunds")} value={r.refunded} />
            </View>
            {r.byMethod.length > 0 && <Parts whole={r.total} items={methods(r.byMethod)} />}
            {r.cashSales.length > 0 && (
              <Section title={t("cashSales")}>
                <Parts whole={sum(r.cashSales.map((m) => m.total))} items={methods(r.cashSales)} />
              </Section>
            )}
            <Rows>
              {!!unreconciled?.count && <Row title={<Txt v="sub">{p("unreconciled")}</Txt>} lead={String(unreconciled.count)} value={<Sum value={unreconciled.total} />} last={<Icon name="chevron" size={14} c={color.faint} />} onPress={() => router.push({ pathname: "/payments", params: { show: "unreconciled" } })} />}
              <Row title={p("title")} last={<Icon name="chevron" size={14} c={color.faint} />} onPress={() => router.push("/payments")} />
            </Rows>
            <Export period={period} />
          </View>
        );
      }}
    </Page>
  );
}

function Debt({ head }: { head: ReactNode }) {
  const t = useTranslations("reports");
  const a = useTranslations("agreements");
  const o = useTranslations("overview");
  const { store } = useSession();
  const asked = useStore("debtReport", {});
  const remind = useRemind();
  const ink = { d1_7: color.warn, d8_30: color.brandSoft, d31: color.down };
  return (
    <Page asked={asked} head={head}>
      {(r) => (
        <>
          <View style={styles.stats}>
            <Stat wide label={t("receivable")} value={r.receivable} note={`${t("agreementCount", { count: r.activeAgreements })} · ${t("asOf", { date: formatDate(businessDate()) })}`} />
            <Stat label={t("overdue")} value={r.overdue} c={r.overdue > 0n ? color.down : undefined} note={t("ofPortfolio", { percent: share(r.overdue, r.receivable) })} />
            <Stat label={t("overdueAgreements")} value={`${r.overdueAgreements} / ${r.activeAgreements}`} note={t("ofAgreements", { percent: share(BigInt(r.overdueAgreements), BigInt(r.activeAgreements)) })} />
          </View>
          {r.overdue > 0n && (
            <Section title={t("agingTitle")}>
              <Parts whole={r.overdue} items={AGING.map((age) => ({ label: t(`aging.${age}`), note: t("customerCount", { count: r.aging[age].customers }), value: r.aging[age].total, dot: ink[age] }))} />
            </Section>
          )}
          <Section title={t("worst")}>
            {remind.refused && <Notice>{remind.refused}</Notice>}
            {remind.sent && (
              <Txt v="sub" role="status" c={color.up} style={{ textAlign: "center" }}>
                {o("reminded")}
              </Txt>
            )}
            <Rows>
              {r.worst.length === 0 && <Empty icon="checkCircle" tone="green" title={t("noOverdue")} />}
              {r.worst.map((w) => (
                <View key={w.id} style={{ flexDirection: "row", alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <Row
                      mark={<Mark name={w.customerName} state={agingOf(w.daysLate) === "d31" ? "overdue" : undefined} />}
                      title={w.customerName}
                      lead={`№${w.number} · ${t("days", { count: w.daysLate })}`}
                      value={<Sum value={w.overdue} c={color.down} />}
                      note={w.disputed && <Badge tone="amber">{a("views.disputed")}</Badge>}
                      onPress={() => router.push({ pathname: "/agreement/[id]", params: { id: w.id } })}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${o("remind")}: ${w.customerName}`}
                    disabled={remind.busy}
                    onPress={() => remind.send(w.id, w.phone, reminderText(w.daysLate, { amount: String(w.due), dueDate: w.oldest, number: String(w.number), store: store?.name ?? "" }, r.card))}
                    style={{ paddingLeft: 4, paddingRight: 18, paddingVertical: 16, opacity: remind.busy ? 0.5 : 1 }}
                  >
                    <Icon name={w.telegram ? "bell" : "sms"} size={20} c={color.brandPale} />
                  </Pressable>
                </View>
              ))}
            </Rows>
          </Section>
        </>
      )}
    </Page>
  );
}

function Stat({ label, value, note, c, wide }: { label: string; value: bigint | string; note?: string; c?: string; wide?: boolean }) {
  return (
    <Card style={[styles.stat, wide && { width: "100%" }]}>
      <Txt v="small" c={color.dim} numberOfLines={1}>
        {label}
      </Txt>
      {typeof value === "string" ? (
        <Txt v="figure" c={c} style={{ fontVariant: ["tabular-nums"] }}>
          {value}
        </Txt>
      ) : (
        <Sum v={wide ? "title" : "figure"} value={value} c={c} />
      )}
      {note && (
        <Txt v="small" c={color.faint}>
          {note}
        </Txt>
      )}
    </Card>
  );
}

// What a sum is made of, each part with its share.
function Parts({ items, whole }: { items: { label: string; note?: string; value: bigint; dot?: string }[]; whole: bigint }) {
  return (
    <Card style={{ gap: 18 }}>
      {items.map((x) => (
        <View key={x.label} style={{ gap: 7 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            {x.dot && <View style={[styles.dot, { backgroundColor: x.dot }]} />}
            <Txt v="sub" style={{ flex: 1, fontWeight: "600" }}>
              {x.label}
            </Txt>
            <Sum value={x.value} />
          </View>
          <Progress part={x.value > 0n ? x.value : 0n} whole={whole > 0n ? whole : 1n} height={6} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <Txt v="small" c={color.dim} style={{ flex: 1 }}>
              {x.note}
            </Txt>
            <Txt v="small" c={color.faint} style={{ fontVariant: ["tabular-nums"] }}>
              {whole > 0n ? `${share(x.value, whole)}%` : ""}
            </Txt>
          </View>
        </View>
      ))}
    </Card>
  );
}

// How near this quarter and the last one are to the thresholds of PQ-294 3(к), whatever period is chosen.
function Registry({ quarters }: { quarters: Answer<"salesReport">["quarters"] }) {
  const t = useTranslations("reports");
  const [now, last] = quarters;
  const rows = [
    { label: t("turnover"), value: `${formatUzs(now.turnover)} UZS`, limit: t("turnoverLimit", { sum: formatUzs(REGISTRY.turnover) }), part: now.turnover, whole: REGISTRY.turnover },
    { label: t("installmentShare"), value: `${percent(now.installment, now.turnover)}%`, limit: t("shareLimit", { percent: String(REGISTRY.sharePercent) }), part: now.installment * 100n, whole: now.turnover * REGISTRY.sharePercent },
  ];
  return (
    <Section title={t("registry")}>
      <Card style={{ gap: 16 }}>
        <Txt v="small" c={color.dim}>
          {t("registryLead", { range: formatRange(now.from, now.to) })}
        </Txt>
        {quarters.map((q) => q.notice !== "ok" && <Notice key={q.from} kind={q.notice === "over" ? "error" : "warn"}>{t(`registryNotice.${q.notice}`, { range: formatRange(q.from, q.to), date: formatDate(q.applyBy) })}</Notice>)}
        {rows.map((r) => (
          <View key={r.label} style={{ gap: 7 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <Txt v="sub">{r.label}</Txt>
              <Txt v="strong" style={{ fontVariant: ["tabular-nums"] }}>
                {r.value}
              </Txt>
            </View>
            <Progress part={r.part > 0n ? r.part : 0n} whole={r.whole > 0n ? r.whole : 1n} height={6} />
            <Txt v="small" c={color.faint}>
              {r.limit}
            </Txt>
          </View>
        ))}
        <Txt v="small" c={color.dim}>
          {t("lastQuarter", { range: formatRange(last.from, last.to), sum: formatUzs(last.turnover), percent: percent(last.installment, last.turnover) })}
        </Txt>
        <Txt v="small" c={color.faint}>
          {t("registryNote")}
        </Txt>
      </Card>
    </Section>
  );
}

const KINDS = ["sales", "payments", "agreements"] as const;

function Export({ period: { from, to } }: { period: Span }) {
  const t = useTranslations("reports");
  const m = useTranslations("mobile");
  const { error } = useErrorText();
  const act = useMutation({
    mutationFn: async (kind: (typeof KINDS)[number]) => {
      const { filename, csv } = await ask("export", { kind, from, to });
      await shareCsv(filename, csv);
    },
  });
  return (
    <Section title={t("export")}>
      <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
        {t("exportLead", { range: formatRange(from, to) })}
      </Txt>
      {KINDS.map((kind) => (
        <Button key={kind} kind="quiet" icon="download" label={t(`exports.${kind}`)} busy={act.isPending && act.variables === kind} disabled={act.isPending} onPress={() => act.mutate(kind)} />
      ))}
      {act.isError && <Notice>{act.error instanceof Refused ? error(act.error)! : m("notPrinted")}</Notice>}
    </Section>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  stat: { width: "47%", flexGrow: 1, gap: 5, padding: 16 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
});
