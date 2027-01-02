import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { formatDateTime } from "@/lib/dates";
import { serialLabel } from "@/lib/imei";
import { formatUzs, sum } from "@/lib/money";
import { Field } from "~/components/field";
import { Icon } from "~/components/icon";
import { PaperButtons } from "~/components/paper-buttons";
import { Sum, Txt } from "~/components/txt";
import { Badge, Button, buzz, Card, IconMark, Notice, Page, Row, Rows, Section, Toggle } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { receiptPaper } from "~/lib/paper";
import { useSession } from "~/lib/session";
import { color } from "~/lib/theme";
import { SALE_TONE } from "~/lib/tones";
import { useAct, useErrorText, useStore } from "~/lib/use-store";

type Data = Answer<"sale">;
const nameOf = (l: Data["lines"][number]) => `${l.name} ${l.variant}`.trim();

export default function SalePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const asked = useStore("sale", { id });
  return <Page asked={asked}>{(d) => <Sale d={d} />}</Page>;
}

// The receipt of a sale, and the way back: a return of a cash sale, the cancellation of one in instalments.
function Sale({ d }: { d: Data }) {
  const t = useTranslations("sales");
  const c = useTranslations("common");
  const m = useTranslations("mobile");
  const { store } = useSession();
  const { sale: s, agreement } = d;
  const off = s.status === "cancelled" || s.status === "returned";
  const facts: [string, string][] = [
    ...(d.customerName ? [[t("customer"), d.customerName] as [string, string]] : []),
    [t("type"), [t(`types.${s.type}`), s.method && c(`methods.${s.method}`)].filter(Boolean).join(" · ")],
    ...(s.discount > 0n ? ([[t("subtotal"), `${formatUzs(s.subtotal)} UZS`], [t("discount"), `−${formatUzs(s.discount)} UZS`]] as [string, string][]) : []),
  ];
  const share = () =>
    Share.share({
      message: [
        store?.name,
        t("number", { number: s.number }),
        formatDateTime(s.createdAt),
        ...d.lines.map((l) => [nameOf(l), l.serial && serialLabel(l.serial), `${l.qty} × ${formatUzs(l.unitPrice)} UZS`, l.warrantyMonths ? t("warranty", { months: l.warrantyMonths }) : null, l.returnId && t("statuses.returned")].filter(Boolean).join(", ")),
        ...facts.map(([k, v]) => `${k}: ${v}`),
        `${t("total")}: ${formatUzs(s.total)} UZS`,
        m("notFiscal"),
      ].join("\n"),
    }).catch(() => {});

  return (
    <>
      <Stack.Screen options={{ title: t("number", { number: s.number }) }} />
      <Card style={{ alignItems: "stretch", gap: 0, paddingVertical: 24 }}>
        <View style={{ alignItems: "center", gap: 6, paddingBottom: 20 }}>
          <IconMark icon={off ? "undo" : "check"} tone={off ? "gray" : "green"} size={60} />
          <Sum v="title" value={s.total} c={off ? color.faint : color.text} style={[{ marginTop: 8 }, off && { textDecorationLine: "line-through" }]} />
          <Txt v="sub" c={color.dim}>
            {formatDateTime(s.createdAt)}
          </Txt>
          <View>
            <Badge tone={SALE_TONE[s.status]}>{t(`statuses.${s.status}`)}</Badge>
          </View>
        </View>
        <View style={styles.cut} />
        <View style={{ gap: 16, paddingVertical: 20 }}>
          {d.lines.map((l) => (
            <View key={l.id} style={{ flexDirection: "row", gap: 16, opacity: l.returnId ? 0.5 : 1 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="strong" style={l.returnId && { textDecorationLine: "line-through" }}>
                  {nameOf(l)}
                </Txt>
                <Txt v="small" selectable c={color.dim} style={{ fontVariant: ["tabular-nums"] }}>
                  {l.serial ? serialLabel(l.serial) : `${l.qty} × ${formatUzs(l.unitPrice)}`}
                </Txt>
                {!!l.warrantyMonths && (
                  <Txt v="small" c={color.faint}>
                    {t("warranty", { months: l.warrantyMonths })}
                  </Txt>
                )}
              </View>
              <Sum value={l.lineTotal} />
            </View>
          ))}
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
      {!off && (
        <View style={{ gap: 10 }}>
          <Button kind="quiet" icon="share" label={m("share")} onPress={share} />
          <PaperButtons name={`${m("receiptFile")}-${s.number}`} html={() => receiptPaper(store?.name ?? "", t("number", { number: s.number }), s.createdAt, s.total, d.lines, facts, t, m)} />
        </View>
      )}

      {(agreement || s.customerId) && (
        <Rows>
          {agreement && <Row title={t("agreement", { number: agreement.number })} last={<Icon name="chevron" size={14} c={color.faint} />} onPress={() => router.push({ pathname: "/agreement/[id]", params: { id: agreement.id } })} />}
          {s.customerId && d.customerName && <Row title={d.customerName} lead={t("customer")} last={<Icon name="chevron" size={14} c={color.faint} />} onPress={() => router.push({ pathname: "/customer/[id]", params: { id: s.customerId! } })} />}
        </Rows>
      )}

      {d.returns.length > 0 && (
        <Section title={t("returns")}>
          <Rows>
            {d.returns.map((r) => (
              <Row key={r.id} title={formatDateTime(r.createdAt)} lead={<Txt v="sub" c={color.dim}>{r.reason}</Txt>} value={<Sum value={r.amount} />} />
            ))}
          </Rows>
        </Section>
      )}
      {s.type === "cash" && d.lines.some((l) => !l.returnId) && s.status !== "cancelled" && <Return key={d.returns.length} d={d} />}
      {s.type === "installment" && s.status === "completed" && agreement && ["pending", "active"].includes(agreement.status) && <Cancel id={s.id} />}
    </>
  );
}

// Whole lines come back and their money goes to the customer (PRD D-5).
function Return({ d }: { d: Data }) {
  const t = useTranslations("sales");
  const m = useTranslations("mobile");
  const o = useTranslations("overview");
  const { formError, fieldError } = useErrorText();
  const act = useAct("returnSale");
  const lines = d.lines.filter((l) => !l.returnId);
  const [asking, setAsking] = useState(false);
  const [chosen, setChosen] = useState(() => (lines.length === 1 ? [lines[0].id] : []));
  const [reason, setReason] = useState("");
  const problem = formError(act.error) ?? fieldError(act.error, "itemIds");
  if (!asking) return <Button kind="danger" icon="undo" label={t("return")} onPress={() => setAsking(true)} />;
  return (
    <Card>
      <Txt v="heading">{t("return")}</Txt>
      <Txt v="sub" c={color.dim}>
        {t("returnLead")}
      </Txt>
      {lines.map((l) => (
        <View key={l.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="strong">{nameOf(l)}</Txt>
            <Txt v="small" c={color.dim}>
              {l.serial ? serialLabel(l.serial) : `${l.qty} × ${formatUzs(l.unitPrice)}`}
            </Txt>
          </View>
          <Toggle label={nameOf(l)} on={chosen.includes(l.id)} onChange={(on) => setChosen((ids) => (on ? [...ids, l.id] : ids.filter((id) => id !== l.id)))} />
        </View>
      ))}
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <Txt v="sub" c={color.dim}>
          {m("refund")}
        </Txt>
        <Sum v="figure" value={sum(lines.filter((l) => chosen.includes(l.id)).map((l) => l.lineTotal))} />
      </View>
      <Field label={t("reason")} value={reason} onChangeText={setReason} error={fieldError(act.error, "reason")} />
      {problem && <Notice>{problem}</Notice>}
      <Button kind="danger" label={t("returnSubmit")} busy={act.isPending} disabled={chosen.length === 0} onPress={() => act.mutate({ id: d.sale.id, itemIds: chosen, reason }, { onSuccess: () => buzz("Success"), onError: () => buzz("Error") })} />
      <Button kind="quiet" label={o("payClose")} onPress={() => setAsking(false)} />
    </Card>
  );
}

// Only while nothing is paid: a down payment is reversed first (USER_FLOWS 9).
function Cancel({ id }: { id: string }) {
  const t = useTranslations("sales");
  const o = useTranslations("overview");
  const { formError, fieldError } = useErrorText();
  const act = useAct("cancelSale");
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const problem = formError(act.error);
  if (!asking) return <Button kind="danger" icon="undo" label={t("cancel")} onPress={() => setAsking(true)} />;
  return (
    <Card>
      <Txt v="heading">{t("cancel")}</Txt>
      <Txt v="sub" c={color.dim}>
        {t("cancelLead")}
      </Txt>
      <Field label={t("reason")} value={reason} onChangeText={setReason} error={fieldError(act.error, "reason")} autoFocus />
      {problem && <Notice>{problem}</Notice>}
      <Button kind="danger" label={t("cancel")} busy={act.isPending} onPress={() => act.mutate({ id, reason }, { onSuccess: () => buzz("Success"), onError: () => buzz("Error") })} />
      <Button kind="quiet" label={o("payClose")} onPress={() => setAsking(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({ cut: { borderTopWidth: 1.5, borderStyle: "dashed", borderColor: color.line } });
