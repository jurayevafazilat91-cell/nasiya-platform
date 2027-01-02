import { router, Stack, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useState } from "react";
import { KeyboardAvoidingView, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { businessDate, formatDateTime, formatNamed } from "@/lib/dates";
import { sum } from "@/lib/money";
import { Chips } from "~/components/chips";
import { Field } from "~/components/field";
import { Period, usePeriod } from "~/components/period";
import { Sum, Txt } from "~/components/txt";
import { Badge, Button, buzz, Empty, IconMark, Limited, Notice, Old, Row, tap, usePull, Waiting } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { useSession } from "~/lib/session";
import { color, gap } from "~/lib/theme";
import { useAct, useErrorText, useStore } from "~/lib/use-store";

type Payment = Answer<"payments">[number];
const ICON = { cash: "cash", card: "card", transfer: "transfer", credit: "wallet" } as const;
// "unreconciled": by card or transfer, and not yet seen in the bank's statement.
const SHOW = ["all", "unreconciled", "cash", "card", "transfer", "credit"] as const;
type Show = (typeof SHOW)[number];

export default function Payments() {
  const t = useTranslations("payments");
  const c = useTranslations("common");
  const o = useTranslations("overview");
  const { locale } = useSession();
  const header = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const today = businessDate();
  const params = useLocalSearchParams<{ show?: Show }>();
  const period = usePeriod();
  const [show, setShow] = useState<Show>(params.show ?? "all");
  const open = show === "unreconciled";
  const asked = useStore("payments", { from: period.from, to: period.to, unreconciled: open });
  const [picked, setPicked] = useState<string[]>([]);

  const list = (asked.data ?? []).filter((p) => show === "all" || open || p.method === show);
  // Only what is on the screen is marked, whatever was chosen before the days were changed.
  const chosen = list.filter((p) => picked.includes(p.id));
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
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={header - insets.bottom} style={{ flex: 1, backgroundColor: color.bg }}>
    <Stack.Screen options={{ title: t("title") }} />
    <SectionList
      sections={days}
      extraData={picked}
      keyExtractor={(p) => p.id}
      contentInsetAdjustmentBehavior="automatic"
      stickySectionHeadersEnabled={false}
      style={{ flex: 1, backgroundColor: color.bg }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={usePull(asked)}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: gap.screen, paddingTop: 6, gap: 12 }}>
          <Old asked={asked} />
          <Period period={period} />
          <Chips items={SHOW.map((key) => ({ key, label: key === "all" ? c("all") : key === "unreconciled" ? t(key) : c(`methods.${key}`) }))} chosen={show} onChoose={setShow} />
          {asked.data && <Sum v="title" value={received(list)} style={{ paddingHorizontal: 2, marginTop: 6 }} />}
          {open && list.length > 0 && (
            <Txt v="sub" c={color.dim} style={{ paddingHorizontal: 2 }}>
              {t("reconcileLead")}
            </Txt>
          )}
        </View>
      }
      ListFooterComponent={<Limited rows={asked.data?.length ?? 0} />}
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
          mark={<IconMark icon={open && picked.includes(p.id) ? "check" : ICON[p.method]} tone={open ? (picked.includes(p.id) ? "green" : "gray") : p.reversed ? "gray" : "green"} />}
          title={p.customerName}
          lead={`${formatDateTime(p.receivedAt).slice(-5)} · ${c(`methods.${p.method}`)} · №${p.number}`}
          value={<Sum value={p.amount} c={p.reversed ? color.faint : color.text} style={p.reversed && { textDecorationLine: "line-through" }} />}
          note={p.reversed ? <Badge tone="gray">{t("reversed")}</Badge> : p.reconciled && <Badge tone="blue">{t("reconciled")}</Badge>}
          onPress={() => {
            if (!open) return router.push({ pathname: "/payment/[id]", params: { id: p.id } });
            tap();
            setPicked(picked.includes(p.id) ? picked.filter((id) => id !== p.id) : [...picked, p.id]);
          }}
        />
      )}
    />
    {open && chosen.length > 0 && <Reconcile payments={chosen} onDone={() => setPicked([])} />}
    </KeyboardAvoidingView>
  );
}

// Those the seller has found in the bank's statement.
function Reconcile({ payments, onDone }: { payments: Payment[]; onDone: () => void }) {
  const t = useTranslations("payments");
  const { error } = useErrorText();
  const act = useAct("reconcile");
  const insets = useSafeAreaInsets();
  const [statementRef, setRef] = useState("");
  return (
    <View style={{ gap: 12, padding: gap.screen, paddingBottom: gap.screen + insets.bottom, borderTopWidth: 1, borderColor: color.line, backgroundColor: color.bg }}>
      {act.isError && <Notice>{error(act.error)!}</Notice>}
      <Field label={t("statementRef")} value={statementRef} onChangeText={setRef} maxLength={60} autoComplete="off" />
      <Button
        icon="check"
        label={`${t("reconcile")} (${payments.length})`}
        busy={act.isPending}
        onPress={() =>
          act.mutate(
            { paymentIds: payments.map((p) => p.id), statementRef },
            {
              onSuccess: () => {
                buzz("Success");
                onDone();
              },
              onError: () => buzz("Error"),
            },
          )
        }
      />
    </View>
  );
}
