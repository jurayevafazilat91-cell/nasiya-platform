import { router, Stack, type Href } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { type ReactNode, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, type ScrollViewInstance, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { assistantFacts, type FactRow, type Facts } from "@/lib/assistant";
import { DUE_AHEAD } from "@/lib/dashboard";
import { formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { CloseButton } from "~/components/close-button";
import { Field } from "~/components/field";
import { Icon } from "~/components/icon";
import { Star } from "~/components/star";
import { Sum, Txt } from "~/components/txt";
import { Button, Card, Mark, Press, Row, Rows, tap, Waiting } from "~/components/ui";
import { type Answer, ask } from "~/lib/api";
import { sms } from "~/lib/contact";
import { useSession } from "~/lib/session";
import { color, due, gap } from "~/lib/theme";
import { useStore } from "~/lib/use-store";

type Kind = "today" | "sms" | "ahead" | "biggest";
type Reply = Answer<"assistant">;
type Asked = { id: number; question: string; kind?: Kind; reply?: Reply };
const READY = ["today", "ahead", "biggest"] as const;

// Tally AI. The ready questions are counted on the phone from what the start page shows; a free one goes to a model,
// which never gets names or phones (D-045).
export default function Assistant() {
  const t = useTranslations("assistant");
  const g = useTranslations("goods");
  const m = useTranslations("mobile");
  const { locale, store } = useSession();
  const insets = useSafeAreaInsets();
  const header = useHeaderHeight();
  const page = useRef<ScrollViewInstance>(null);
  const today = useStore("today", {});
  const [asked, setAsked] = useState<Asked[]>([]);
  const [typed, setTyped] = useState("");
  const facts = today.data && assistantFacts(today.data.due, today.data.today, store?.name ?? "", today.data.card);
  const busy = asked.some((q) => !q.kind && !q.reply);

  const say = (question: string, kind?: Kind) => {
    tap();
    const id = asked.length;
    setAsked((all) => [...all, { id, question, kind }]);
    return id;
  };
  async function send() {
    const question = typed.trim();
    if (!question || busy) return;
    setTyped("");
    const id = say(question);
    const reply = await ask("assistant", { question, locale }).catch((): Reply => ({ ok: false, error: "failed" }));
    setAsked((all) => all.map((q) => (q.id === id ? { ...q, reply } : q)));
  }
  const ready = READY.map((kind) => <Ready key={kind} label={t(`ask.${kind}`, { days: DUE_AHEAD })} onPress={(label) => say(label, kind)} />);

  return (
    // The field's own space for the phone's bottom edge goes behind the keyboard.
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={(process.env.EXPO_OS === "ios" ? insets.top + 56 : header) - insets.bottom} style={{ flex: 1, backgroundColor: color.bg }}>
      <Stack.Screen options={{ title: "Tally AI", headerLeft: () => <CloseButton /> }} />
      <ScrollView
        ref={page}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => asked.length > 0 && page.current?.scrollToEnd({ animated: true })}
        contentContainerStyle={{ padding: gap.screen, paddingBottom: 24, gap: 18, flexGrow: 1 }}
      >
        {asked.length === 0 && (
          <View style={{ flex: 1, justifyContent: "center", gap: 24, paddingVertical: 24 }}>
            <View style={{ alignItems: "center", gap: 20 }}>
              <Star size={72} />
              <Txt v="title" style={{ textAlign: "center" }}>
                {t("hello")}
              </Txt>
            </View>
            <View style={{ gap: 10 }}>
              {ready}
              <Ready icon="camera" label={g("button")} onPress={() => router.push("/goods")} />
            </View>
            <Txt v="small" c={color.faint} style={{ textAlign: "center" }}>
              {t("free.privacy")}
            </Txt>
          </View>
        )}
        {asked.map((q) => (
          <View key={q.id} style={{ gap: 14 }}>
            <View style={styles.question}>
              <Txt c="#fff">{q.question}</Txt>
            </View>
            {q.kind ? facts ? <Counted kind={q.kind} facts={facts} onAsk={say} /> : <Waiting asked={today} /> : <Said reply={q.reply} />}
          </View>
        ))}
        {asked.length > 0 && !busy && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gap.screen, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: gap.screen, gap: 8 }}>
            {ready}
          </ScrollView>
        )}
      </ScrollView>
      <View style={{ paddingHorizontal: gap.screen, paddingTop: 4, paddingBottom: 10 + insets.bottom }}>
        <Field
          label={m("ask")}
          bare
          value={typed}
          onChangeText={setTyped}
          placeholder={m("ask")}
          maxLength={300}
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={send}
          last={
            <Press accessibilityLabel={t("send")} disabled={busy || !typed.trim()} onPress={send} style={[styles.send, (busy || !typed.trim()) && { backgroundColor: color.raised }]}>
              <Icon name="send" size={18} />
            </Press>
          }
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const Ready = ({ label, icon = "ai", onPress }: { label: string; icon?: "ai" | "camera"; onPress: (label: string) => void }) => (
  <Press onPress={() => onPress(label)} style={styles.ready}>
    <Icon name={icon} size={17} c={color.brandPale} />
    <Txt v="sub" style={{ flexShrink: 1 }}>
      {label}
    </Txt>
  </Press>
);

const toAgreement = (id: string): Href => ({ pathname: "/agreement/[id]", params: { id } });

// A model knows a customer only by the agreement's number; the name is put back here.
function Said({ reply }: { reply?: Reply }) {
  const t = useTranslations("assistant");
  if (!reply)
    return (
      <View role="status" style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <ActivityIndicator color={color.brandSoft} />
        <Txt v="sub" c={color.dim}>
          {t("free.thinking")}
        </Txt>
      </View>
    );
  if ("error" in reply) return <Card><Txt>{t(`free.${reply.error}`)}</Txt></Card>;
  return (
    <Card>
      <Txt selectable role="status">
        {reply.text
          .replace(/(\d) (?=\d{3}|UZS)/g, "$1\u00a0")
          .split(/(№\s?\d+)/)
          .map((part, i) => {
            const row = i % 2 ? reply.agreements.find((a) => a.number === Number(part.replace(/\D/g, ""))) : undefined;
            return row ? (
              <Txt key={i} accessibilityRole="link" c={color.brandPale} style={{ fontWeight: "600" }} onPress={() => router.push(toAgreement(row.id))}>
                {part} {row.name}
              </Txt>
            ) : (
              part
            );
          })}
      </Txt>
      <Txt v="small" c={color.faint}>
        {t("free.check")}
      </Txt>
    </Card>
  );
}

function Counted({ kind, facts, onAsk }: { kind: Kind; facts: Facts; onAsk: (question: string, kind: Kind) => void }) {
  const t = useTranslations("assistant");
  const days = { days: DUE_AHEAD };
  if (kind === "biggest")
    return (
      <Answered lead={facts.biggest.length ? t("biggestLead", days) : t("aheadNone", days)}>
        <People rows={facts.biggest} />
      </Answered>
    );
  if (kind !== "today") {
    const rows = kind === "sms" ? facts.due.rows : facts.upcoming.rows;
    return (
      <Answered lead={rows.length ? t("textsLead") : t("aheadNone", days)}>
        {rows.map((r) => (
          <Card key={r.id}>
            <Txt v="strong">{r.customerName}</Txt>
            <Txt v="sub" selectable c={color.soft}>
              {r.text}
            </Txt>
            <Button kind="quiet" icon="sms" label="SMS" onPress={() => sms(r.phone, r.text)} />
          </Card>
        ))}
      </Answered>
    );
  }
  const lit = (state: "due" | "overdue") => ({
    amount: formatUzs(facts[state].total),
    sum: (text: ReactNode) => (
      <Txt c={due[state].sum} style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
        {text}
      </Txt>
    ),
  });
  const write = t("ask.sms", { count: facts.due.customers });
  return (
    <Answered
      lead={
        <>
          {facts.due.rows.length ? t.rich("dueToday", { count: facts.due.customers, ...lit("due") }) : t("dueNone")} {facts.overdue.rows.length ? t.rich("late", { count: facts.overdue.rows.length, ...lit("overdue") }) : t("lateNone")}
        </>
      }
    >
      {facts.first.length > 0 && <Txt v="strong">{t("first")}</Txt>}
      <People rows={facts.first} />
      {facts.due.rows.length > 0 && <Button icon="sms" label={write} onPress={() => onAsk(write, "sms")} />}
      {facts.overdue.rows.length > 0 && <Button kind="quiet" icon="chart" label={t("report")} onPress={() => router.push({ pathname: "/reports", params: { tab: "debt" } })} />}
    </Answered>
  );
}

const Answered = ({ lead, children }: { lead: ReactNode; children: ReactNode }) => (
  <View role="status" style={{ gap: 14 }}>
    <Txt>{lead}</Txt>
    {children}
  </View>
);

const People = ({ rows }: { rows: FactRow[] }) =>
  rows.length > 0 && (
    <Rows>
      {rows.map((r) => (
        <Row key={r.id} mark={<Mark name={r.customerName} state={r.state} />} title={r.customerName} lead={`№${r.number} · ${formatDate(r.dueDate)}`} value={<Sum value={r.amount} c={due[r.state].sum} />} onPress={() => router.push(toAgreement(r.id))} />
      ))}
    </Rows>
  );

const styles = StyleSheet.create({
  question: { alignSelf: "flex-end", maxWidth: "86%", backgroundColor: color.brand, borderRadius: 20, borderBottomRightRadius: 6, borderCurve: "continuous", paddingHorizontal: 16, paddingVertical: 11 },
  ready: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, borderCurve: "continuous", backgroundColor: color.card },
  send: { width: 40, height: 40, borderRadius: 13, borderCurve: "continuous", marginRight: 6, alignItems: "center", justifyContent: "center", backgroundColor: color.brand },
});
