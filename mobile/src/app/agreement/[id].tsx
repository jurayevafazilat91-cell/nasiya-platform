import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { businessDate, daysBetween, formatDate, formatDateTime } from "@/lib/dates";
import { formatUzs, sum } from "@/lib/money";
import { reminderText } from "@/lib/reminder";
import { Icon } from "~/components/icon";
import { PaperButtons } from "~/components/paper-buttons";
import { Progress } from "~/components/progress";
import { Sum, Txt } from "~/components/txt";
import { Action, Badge, Button, buzz, Card, Notice, Page, Press, Row, Rows, Section, Toggle } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { call, sms, sure } from "~/lib/contact";
import { contractPaper } from "~/lib/paper";
import { useSession } from "~/lib/session";
import { color, gradient, tone } from "~/lib/theme";
import { AGREEMENT_TONE, ITEM_TONE } from "~/lib/tones";
import { useRemind } from "~/lib/use-remind";
import { useAct, useErrorText, useStore } from "~/lib/use-store";

type Data = Answer<"agreement">;

export default function AgreementPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const asked = useStore("agreement", { id });
  return <Page asked={asked}>{(d) => <Agreement d={d} />}</Page>;
}

// What a reminder asks for (server dueRows): everything due up to today or, before that, the next instalment.
function owedNow(schedule: Data["schedule"], today: string) {
  const open = schedule.filter((i) => i.paid < i.amount);
  const now = open.filter((i) => i.dueDate <= today);
  return { dueDate: open[0]?.dueDate, amount: sum((now.length ? now : open.slice(0, 1)).map((i) => i.amount - i.paid)) };
}

function Agreement({ d }: { d: Data }) {
  const t = useTranslations("agreements");
  const o = useTranslations("overview");
  const c = useTranslations("common");
  const m = useTranslations("mobile");
  const paper = useTranslations("contract");
  const { store } = useSession();
  const { error } = useErrorText();
  const remind = useRemind();
  const dispute = useAct("setDisputed");
  const { agreement: a } = d;
  const open = (a.status === "active" || a.status === "disputed") && d.remaining > 0n;
  const today = businessDate();

  function sendReminder() {
    const { dueDate, amount } = owedNow(d.schedule, today);
    if (dueDate) remind.send(a.id, d.customerPhone, reminderText(daysBetween(dueDate, today), { amount: amount.toString(), dueDate, number: String(a.number), store: store?.name ?? "" }, d.card));
  }
  const refused = remind.refused ?? error(dispute.error);

  return (
    <>
      <Stack.Screen options={{ title: t("number", { number: a.number }) }} />
      <View style={[styles.hero, gradient("linear-gradient(150deg, #33264f, #1d1a27 62%)")]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Press accessibilityLabel={d.customerName} onPress={() => router.push({ pathname: "/customer/[id]", params: { id: a.customerId } })} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Txt v="strong" numberOfLines={1} style={{ flexShrink: 1 }}>
              {d.customerName}
            </Txt>
            <Icon name="chevron" size={13} c={color.dim} />
          </Press>
          <Badge tone={AGREEMENT_TONE[d.view]}>{t(`views.${d.view}`)}</Badge>
        </View>
        <View style={{ gap: 2 }}>
          <Txt v="sub" c={color.dim}>
            {t("remaining")}
          </Txt>
          <Sum v="hero" value={d.remaining} />
        </View>
        <Progress part={d.paid} whole={d.total} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <Small label={t("paid")} value={d.paid} />
          <Small label={t("total")} value={d.total} right />
        </View>
        {d.overdue > 0n && (
          <View style={[styles.late, { backgroundColor: tone.pink.fill }]}>
            <Txt v="sub" c={tone.pink.text} style={{ flex: 1, fontWeight: "600" }}>
              {t("overdue")}
            </Txt>
            <Sum value={d.overdue} c={tone.pink.text} />
          </View>
        )}
      </View>

      <View style={{ flexDirection: "row", marginTop: -4 }}>
        {open && <Action main icon="cash" label={m("pay")} onPress={() => router.push({ pathname: "/pay/[id]", params: { id: a.id } })} />}
        <Action icon="phone" label={o("call")} onPress={() => call(d.customerPhone)} />
        <Action icon="sms" label={m("sms")} onPress={() => sms(d.customerPhone)} />
        {open && <Action icon="bell" label={o("remind")} disabled={remind.busy} onPress={sendReminder} />}
      </View>
      {refused && <Notice>{refused}</Notice>}
      {remind.sent && (
        <Txt v="sub" role="status" c={color.up} style={{ textAlign: "center" }}>
          {o("reminded")}
        </Txt>
      )}

      {a.status === "pending" && <Confirm d={d} />}
      {a.status !== "pending" && a.warnings.length > 0 && <Warnings of={a.warnings} />}

      <Section title={t("schedule")} aside={<Txt v="sub" c={color.dim}>{t("scheduleLead", { count: a.installmentsCount })}</Txt>}>
        <Card style={{ gap: 0, paddingVertical: 8 }}>
          {d.schedule.map((i, n) => (
            <Step key={i.id} item={i} last={n === d.schedule.length - 1} />
          ))}
        </Card>
      </Section>

      <Section title={t("payments")}>
        {d.payments.length === 0 ? (
          <Card>
            <Txt v="sub" c={color.dim}>
              {t("noPayments")}
            </Txt>
          </Card>
        ) : (
          <Rows>
            {d.payments.map((p) => (
              <Row
                key={p.id}
                title={formatDateTime(p.receivedAt)}
                lead={`№${p.number} · ${c(`methods.${p.method}`)}`}
                value={<Sum value={p.amount} c={p.reversed ? color.faint : color.text} style={p.reversed && { textDecorationLine: "line-through" }} />}
                note={p.reversed && <Badge tone="gray">{t("reversed")}</Badge>}
                last={<Icon name="chevron" size={14} c={color.faint} />}
                onPress={() => router.push({ pathname: "/payment/[id]", params: { id: p.id } })}
              />
            ))}
          </Rows>
        )}
      </Section>

      <Section title={t("terms")}>
        <Rows>
          {[
            ...d.lines.map((l, i) => <Row key={`line-${i}`} title={`${l.name} ${l.variant}`.trim()} lead={l.serial ?? undefined} value={<Sum value={l.lineTotal} />} />),
            <Row key="price" title={<Txt v="sub" c={color.dim}>{t("cashPrice")}</Txt>} value={<Sum value={a.cashPrice} />} />,
            <Row key="markup" title={<Txt v="sub" c={color.dim}>{t("markup")}</Txt>} value={<Sum value={a.markup} />} />,
            <Row key="down" title={<Txt v="sub" c={color.dim}>{t("downPayment")}</Txt>} value={<Sum value={a.downPayment} />} />,
            <Row key="count" title={<Txt v="sub" c={color.dim}>{t("count")}</Txt>} value={<Txt v="strong">{a.installmentsCount}</Txt>} />,
            <Row key="first" title={<Txt v="sub" c={color.dim}>{t("firstDue")}</Txt>} value={<Txt v="strong">{formatDate(a.firstDueDate)}</Txt>} />,
            <Row key="sale" title={t("sale")} last={<Icon name="chevron" size={14} c={color.faint} />} onPress={() => router.push({ pathname: "/sale/[id]", params: { id: a.saleId } })} />,
          ]}
        </Rows>
      </Section>

      <Section title={t("contract")}>
        <PaperButtons name={`${m("contractFile")}-${a.number}`} html={() => contractPaper(d, paper)} />
        <Txt v="small" selectable c={color.faint} style={{ paddingHorizontal: 4 }}>
          {t("hash")}: {a.termsHash}
        </Txt>
      </Section>

      {(a.status === "active" || a.status === "disputed") && (
        <View style={{ gap: 10 }}>
          <Button kind="quiet" label={a.status === "active" ? t("disputeMark") : t("disputeClear")} busy={dispute.isPending} onPress={() => sure(`${t("dispute")}. ${t("disputeLead")}`, a.status === "active" ? t("disputeMark") : t("disputeClear"), m("cancel"), () => dispute.mutate({ id: a.id, disputed: a.status === "active" }))} />
        </View>
      )}
    </>
  );
}

const Small = ({ label, value, right }: { label: string; value: bigint; right?: boolean }) => (
  <View style={{ flex: 1, alignItems: right ? "flex-end" : "flex-start" }}>
    <Txt v="small" c={color.dim}>
      {label}
    </Txt>
    <Sum value={value} />
  </View>
);

function Warnings({ of }: { of: unknown[] }) {
  const t = useTranslations("agreements");
  return <Notice kind="warn">{`${t("pq294Title")}: ${(of as ("term" | "priceCap" | "markupCap")[]).map((w) => t(`pq294.${w}`)).join("; ")}`}</Notice>;
}

function Confirm({ d }: { d: Data }) {
  const t = useTranslations("agreements");
  const { error, fieldError } = useErrorText();
  const act = useAct("confirmAgreement");
  const [explained, setExplained] = useState(false);
  const { warnings, id } = d.agreement;
  const problem = fieldError(act.error, "warningsExplained") ?? error(act.error);
  return (
    <Card style={{ borderWidth: 1, borderColor: "#846ecc66" }}>
      <Txt v="heading">{t("confirm")}</Txt>
      <Txt v="sub" c={color.dim}>
        {t("confirmLead")}
      </Txt>
      {warnings.length > 0 && (
        <>
          <Warnings of={warnings} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Txt v="sub" style={{ flex: 1 }}>
              {t("warningsExplained")}
            </Txt>
            <Toggle label={t("warningsExplained")} on={explained} onChange={setExplained} />
          </View>
        </>
      )}
      {problem && <Notice>{problem}</Notice>}
      <Button label={t("confirmSubmit")} icon="check" busy={act.isPending} onPress={() => act.mutate({ id, warningsExplained: explained ? "on" : "" }, { onSuccess: () => buzz("Success"), onError: () => buzz("Error") })} />
    </Card>
  );
}

// One instalment on the line of the schedule.
function Step({ item: i, last }: { item: Data["schedule"][number]; last: boolean }) {
  const t = useTranslations("agreements");
  const look = tone[ITEM_TONE[i.status]];
  const paid = i.status === "paid";
  return (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <View style={{ alignItems: "center", width: 24 }}>
        <View style={[styles.dot, { backgroundColor: look.fill }]}>
          {paid ? (
            <Icon name="check" size={12} c={look.text} />
          ) : (
            <Txt v="small" c={look.text} style={{ fontSize: 11, lineHeight: 14, fontWeight: "700" }}>
              {i.seq}
            </Txt>
          )}
        </View>
        {!last && <View style={{ flex: 1, width: 2, backgroundColor: paid ? "#35b88b59" : color.line }} />}
      </View>
      <View style={{ flex: 1, flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 9 }}>
        <View style={{ flex: 1 }}>
          <Txt v="strong" c={paid ? color.dim : color.text}>
            {formatDate(i.dueDate)}
          </Txt>
          <Txt v="small" c={look.text}>
            {i.seq === 0 ? `${t("down")} · ` : ""}
            {t(`itemStatus.${i.status}`)}
          </Txt>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Sum value={i.amount} c={paid ? color.dim : color.text} />
          {i.paid > 0n && i.paid < i.amount && (
            <Txt v="small" c={color.dim}>
              {t("paid")}: {formatUzs(i.paid)}
            </Txt>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 28, borderCurve: "continuous", padding: 22, gap: 16, boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.1)" },
  late: { flexDirection: "row", alignItems: "center", borderRadius: 14, borderCurve: "continuous", paddingHorizontal: 14, paddingVertical: 10 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 11 },
});
