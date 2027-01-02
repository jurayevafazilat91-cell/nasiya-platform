import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { Field } from "~/components/field";
import { Icon } from "~/components/icon";
import { PaperButtons } from "~/components/paper-buttons";
import { Sum, Txt } from "~/components/txt";
import { Badge, Button, buzz, Card, IconMark, Notice, Page, Row, Rows, Section } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { receiptPaper } from "~/lib/paper";
import { useSession } from "~/lib/session";
import { color } from "~/lib/theme";
import { useAct, useErrorText, useStore } from "~/lib/use-store";

export default function PaymentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const asked = useStore("payment", { id });
  return <Page asked={asked}>{(d) => <Receipt d={d} />}</Page>;
}

// The receipt: where the money went and what is left to pay.
function Receipt({ d }: { d: Answer<"payment"> }) {
  const t = useTranslations("payments");
  const a = useTranslations("agreements");
  const c = useTranslations("common");
  const s = useTranslations("sales");
  const m = useTranslations("mobile");
  const { store } = useSession();
  const { payment: p } = d;
  const facts: [string, string][] = [
    [t("customer"), d.customerName],
    [t("agreement"), `№${d.agreementNumber}`],
    [t("method"), c(`methods.${p.method}`)],
    ...(p.reference ? [[t("reference"), p.reference] as [string, string]] : []),
    ...(d.toCredit > 0n ? [[t("toCredit"), `${formatUzs(d.toCredit)} UZS`] as [string, string]] : []),
    [t("remaining"), `${formatUzs(d.remaining)} UZS`],
  ];
  const share = () => Share.share({ message: [store?.name, t("number", { number: p.number }), formatDateTime(p.receivedAt), `${t("amount")}: ${formatUzs(p.amount)} UZS`, ...facts.map(([k, v]) => `${k}: ${v}`), m("notFiscal")].join("\n") }).catch(() => {});

  return (
    <>
      <Stack.Screen options={{ title: t("number", { number: p.number }) }} />
      <Card style={{ alignItems: "stretch", gap: 0, paddingVertical: 24 }}>
        <View style={{ alignItems: "center", gap: 6, paddingBottom: 20 }}>
          <IconMark icon={d.reversed ? "undo" : "check"} tone={d.reversed ? "gray" : "green"} size={60} />
          <Sum v="title" value={p.amount} c={d.reversed ? color.faint : color.text} style={[{ marginTop: 8 }, d.reversed && { textDecorationLine: "line-through" }]} />
          <Txt v="sub" c={color.dim}>
            {formatDateTime(p.receivedAt)}
          </Txt>
          {d.reversed && <View><Badge tone="gray">{t("reversed")}</Badge></View>}
          {!d.reversed && d.reconciled && <View><Badge tone="green">{t("reconciled")}</Badge></View>}
        </View>
        <View style={styles.cut} />
        <View style={{ gap: 13, paddingTop: 20 }}>
          {facts.map(([label, value]) => (
            <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
              <Txt v="sub" c={color.dim}>
                {label}
              </Txt>
              <Txt v="sub" selectable style={{ flexShrink: 1, textAlign: "right", fontWeight: "600", fontVariant: ["tabular-nums"] }}>
                {value}
              </Txt>
            </View>
          ))}
        </View>
        <Txt v="small" c={color.faint} style={{ textAlign: "center", paddingTop: 18 }}>
          {m("notFiscal")}
        </Txt>
      </Card>
      {!d.reversed && (
        <View style={{ gap: 10 }}>
          <Button kind="quiet" icon="share" label={m("share")} onPress={share} />
          <PaperButtons name={`${m("receiptFile")}-${p.number}`} html={() => receiptPaper(store?.name ?? "", t("number", { number: p.number }), p.receivedAt, p.amount, [], facts, s, m)} />
        </View>
      )}

      <Section title={t("allocations")}>
        {d.allocations.length === 0 ? (
          <Card>
            <Txt v="sub" c={color.dim}>
              {t("noAllocations")}
            </Txt>
          </Card>
        ) : (
          <Rows>
            {d.allocations.map((x) => (
              <Row key={x.seq} title={formatDate(x.dueDate)} lead={x.seq === 0 ? a("down") : undefined} value={<Sum value={x.amount} />} />
            ))}
          </Rows>
        )}
      </Section>
      {p.note && (
        <Card>
          <Txt v="sub" c={color.dim}>
            {p.note}
          </Txt>
        </Card>
      )}
      <Rows>{[<Row key="a" title={a("number", { number: d.agreementNumber })} lead={d.customerName} last={<Icon name="chevron" size={14} c={color.faint} />} onPress={() => router.push({ pathname: "/agreement/[id]", params: { id: p.agreementId } })} />]}</Rows>
      {d.reversal ? (
        <Section title={t("reversal")}>
          <Card>
            <Txt>{d.reversal.reason}</Txt>
            <Txt v="sub" c={color.dim}>
              {formatDateTime(d.reversal.createdAt)}
            </Txt>
          </Card>
        </Section>
      ) : (
        <Reverse id={p.id} />
      )}
    </>
  );
}

// A mistake is not deleted but reversed, and the reason stays (PRD F-6).
function Reverse({ id }: { id: string }) {
  const t = useTranslations("payments");
  const o = useTranslations("overview");
  const { formError, fieldError } = useErrorText();
  const act = useAct("reversePayment");
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const problem = formError(act.error);
  if (!asking) return <Button kind="danger" icon="undo" label={t("reverse")} onPress={() => setAsking(true)} />;
  return (
    <Card>
      <Txt v="heading">{t("reverse")}</Txt>
      <Txt v="sub" c={color.dim}>
        {t("reverseLead")}
      </Txt>
      {problem && <Notice>{problem}</Notice>}
      <Field label={t("reason")} value={reason} onChangeText={setReason} error={fieldError(act.error, "reason")} autoFocus />
      <Button kind="danger" label={t("reverse")} busy={act.isPending} onPress={() => act.mutate({ id, reason }, { onSuccess: () => buzz("Success"), onError: () => buzz("Error") })} />
      <Button kind="quiet" label={o("payClose")} onPress={() => setAsking(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({ cut: { borderTopWidth: 1.5, borderStyle: "dashed", borderColor: color.line } });
