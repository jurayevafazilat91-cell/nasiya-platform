import { Redirect, router, Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { businessDate, formatDate } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { Portal, Telegram } from "~/components/customer-links";
import { Progress } from "~/components/progress";
import { Sum, Txt } from "~/components/txt";
import { Action, Badge, buzz, Button, Card, chevron, IconMark, Mark, Notice, Page, Press, Row, Rows, Section } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { call, sms, sure } from "~/lib/contact";
import { color } from "~/lib/theme";
import { AGREEMENT_TONE, SALE_TONE } from "~/lib/tones";
import { useAct, useErrorText, useStore } from "~/lib/use-store";

export default function CustomerPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const asked = useStore("customer", { id });
  if (asked.data?.mergedIntoId) return <Redirect href={{ pathname: "/customer/[id]", params: { id: asked.data.mergedIntoId } }} />;
  return <Page asked={asked}>{(c) => <Customer c={c} />}</Page>;
}

function Customer({ c }: { c: Answer<"customer"> }) {
  const t = useTranslations("customers");
  const a = useTranslations("agreements");
  const o = useTranslations("overview");
  const s = useTranslations("sales");
  const m = useTranslations("mobile");
  return (
    <>
      <Stack.Screen options={{ title: "" }} />
      <View style={{ alignItems: "center", gap: 6 }}>
        <Mark name={c.fullName} size={84} />
        <Txt v="title" accessibilityRole="header" style={{ textAlign: "center", marginTop: 8 }}>
          {c.fullName}
        </Txt>
        <Txt selectable c={color.dim} style={{ fontVariant: ["tabular-nums"] }}>
          {formatPhone(c.phone)}
        </Txt>
        {c.removedAt && <View><Badge tone="gray">{t("removed")}</Badge></View>}
      </View>
      <View style={{ flexDirection: "row", paddingHorizontal: 12 }}>
        <Action main icon="phone" label={o("call")} onPress={() => call(c.phone)} />
        <Action icon="sms" label={m("sms")} onPress={() => sms(c.phone)} />
        {!c.removedAt && <Action icon="edit" label={t("edit")} onPress={() => router.push({ pathname: "/customer-form", params: { id: c.id } })} />}
      </View>

      <Section title={a("title")}>
        {c.agreements.length === 0 && (
          <Card>
            <Txt v="sub" c={color.dim}>
              {a("empty")}
            </Txt>
          </Card>
        )}
        {c.agreements.map((x) => (
          <Press key={x.id} onPress={() => router.push({ pathname: "/agreement/[id]", params: { id: x.id } })}>
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Txt v="strong">№{x.number}</Txt>
                <Badge tone={AGREEMENT_TONE[x.view]}>{a(`views.${x.view}`)}</Badge>
              </View>
              <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Txt v="small" c={color.dim}>
                    {a("remaining")}
                  </Txt>
                  <Sum v="figure" value={x.total - x.paid} />
                </View>
                {x.nextDue && (
                  <View style={{ alignItems: "flex-end" }}>
                    <Txt v="small" c={color.dim}>
                      {x.overdue > 0n ? a("overdue") : a("nextDue")}
                    </Txt>
                    {x.overdue > 0n ? <Sum value={x.overdue} c={color.down} /> : <Txt v="strong">{formatDate(x.nextDue)}</Txt>}
                  </View>
                )}
              </View>
              <Progress part={x.paid} whole={x.total} />
            </Card>
          </Press>
        ))}
      </Section>

      <Rows>
        {c.credit > 0n && <Row title={t("credit")} lead={t("refund")} value={<Sum value={c.credit} c={color.up} />} last={chevron} onPress={() => router.push({ pathname: "/refund/[id]", params: { id: c.id } })} />}
        {c.phone2 && <Row title={t("phone2")} value={<Txt v="sub" c={color.brandPale}>{formatPhone(c.phone2)}</Txt>} onPress={() => call(c.phone2!)} />}
        {c.address && <Row title={t("address")} lead={<Txt v="sub" c={color.dim}>{c.address}</Txt>} />}
        {c.notes && <Row title={t("notes")} lead={<Txt v="sub" c={color.dim}>{c.notes}</Txt>} />}
        <Row title={t("consent")} value={<Txt v="sub" c={color.dim}>{[c.consent.telegram && "Telegram", c.consent.sms && "SMS"].filter(Boolean).join(", ") || t("noConsent")}</Txt>} />
        <Row title={t("since")} value={<Txt v="sub" c={color.dim}>{formatDate(businessDate(c.createdAt))}</Txt>} />
      </Rows>

      {c.sales.length > 0 && (
        <Section title={t("sales")}>
          <Rows>
            {c.sales.map((x) => (
              <Row key={x.id} onPress={() => router.push({ pathname: "/sale/[id]", params: { id: x.id } })} title={`№${x.number}`} lead={formatDate(businessDate(x.createdAt))} value={<Sum value={x.total} />} note={x.status !== "completed" && <Badge tone={SALE_TONE[x.status]}>{s(`statuses.${x.status}`)}</Badge>} />
            ))}
          </Rows>
        </Section>
      )}

      {!c.removedAt && (
        <>
          <Portal customer={c} />
          {c.bot && <Telegram customer={c} />}
          <Rows>
            <Row mark={<IconMark icon="merge" />} title={t("merge")} last={chevron} onPress={() => router.push({ pathname: "/merge/[id]", params: { id: c.id } })} />
          </Rows>
          <Delete c={c} />
        </>
      )}
    </>
  );
}

// Refused while there is a debt or a balance; the receipts and agreements stay in the reports.
function Delete({ c }: { c: Answer<"customer"> }) {
  const t = useTranslations("customers");
  const m = useTranslations("mobile");
  const { error } = useErrorText();
  const act = useAct("deleteCustomer");
  const problem = error(act.error);
  const run = () =>
    act.mutate(
      { id: c.id },
      {
        onSuccess: () => {
          buzz("Success");
          router.back();
        },
        onError: () => buzz("Error"),
      },
    );
  return (
    <View style={{ gap: 10 }}>
      {problem && <Notice>{problem}</Notice>}
      <Button kind="danger" icon="trash" label={t("delete")} busy={act.isPending} onPress={() => sure(`${c.fullName}. ${t(c.sales.length > 0 ? "deleteLeadSales" : "deleteLead")}`, t("deleteSubmit"), m("cancel"), run)} />
    </View>
  );
}
