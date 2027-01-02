import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { addDays, addMonthsClamped, businessDate, formatDate } from "@/lib/dates";
import { MAX_INSTALLMENTS } from "@/lib/installments";
import { parseUzs } from "@/lib/money";
import { type SoldBefore, useCart } from "~/components/cart";
import { Chips } from "~/components/chips";
import { DayStrip } from "~/components/day-strip";
import { SumField } from "~/components/field";
import { Icon } from "~/components/icon";
import { AT_TILL, Methods } from "~/components/methods";
import { Stepper } from "~/components/stepper";
import { Sum, Txt } from "~/components/txt";
import { Button, buzz, Card, IconMark, Mark, Notice, Press, Row, Rows, Scroller, tap, Toggle } from "~/components/ui";
import { type Answer, ask, Refused } from "~/lib/api";
import { color, gap, gradient } from "~/lib/theme";
import { useAct, useErrorText, useSettled } from "~/lib/use-store";

const COUNTS = ["3", "6", "9", "12"] as const;

// How it is paid: at once, or in instalments with a schedule that the server works out as the terms are typed.
export default function Checkout() {
  const t = useTranslations("pos");
  const e = useTranslations("errors");
  const { error } = useErrorText(true);
  const cart = useCart();
  const act = useAct("sell");
  const inParts = cart.type === "installment";

  const terms = JSON.stringify(cart.quoteInput());
  const settled = useSettled(terms);
  const asked = useQuery({ queryKey: ["quote", settled], queryFn: () => ask("quote", JSON.parse(settled)), enabled: inParts, placeholderData: keepPreviousData });
  const fresh = settled === terms && !asked.isPlaceholderData && !asked.error;
  const quote = asked.error ? undefined : asked.data;

  const ready = (!inParts || (!!cart.customer && !!quote && fresh && !quote.blocked)) && (cart.sold.length === 0 || cart.resell);
  const resold = act.error instanceof Refused && act.error.code === "serialSold";
  const problem = resold ? null : error(act.error);

  const sell = () =>
    act.mutate(cart.saleInput(), {
      onSuccess: ({ id, agreementId }) => {
        buzz("Success");
        router.replace(agreementId ? { pathname: "/agreement/[id]", params: { id: agreementId } } : { pathname: "/sale/[id]", params: { id } });
      },
      onError: (x) => {
        buzz("Error");
        if (x instanceof Refused && x.code === "serialSold") cart.change({ sold: x.data as SoldBefore[], resell: false });
      },
    });

  return (
    <>
      <Stack.Screen options={{ title: t("checkout") }} />
      <Scroller keyboardDismissMode="on-drag" contentContainerStyle={{ padding: gap.screen, paddingTop: 8, paddingBottom: 48, gap: 22 }}>
        <View style={{ alignItems: "center", gap: 2, paddingVertical: 8 }}>
          <Txt v="sub" c={color.dim}>
            {t("total")}
          </Txt>
          <Sum v="hero" value={cart.total} />
        </View>

        <View accessibilityRole="radiogroup" accessibilityLabel={t("type")} style={styles.types}>
          {(["cash", "installment"] as const).map((type) => {
            const on = type === cart.type;
            return (
              <Pressable
                key={type}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  tap();
                  cart.change({ type });
                }}
                style={[styles.type, on && styles.typeOn]}
              >
                <Txt v="strong" c={on ? color.text : color.dim}>
                  {t(`types.${type}`)}
                </Txt>
              </Pressable>
            );
          })}
        </View>

        <Rows>
          {[
            cart.customer ? (
              <View key="customer" style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Row mark={<Mark name={cart.customer.fullName} />} title={cart.customer.fullName} lead={cart.customer.phone} onPress={() => router.push("/sell/customer")} />
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={t("remove")} onPress={() => cart.change({ customer: null })} style={{ padding: 20 }}>
                  <Icon name="close" size={16} c={color.dim} />
                </Pressable>
              </View>
            ) : (
              <Row key="customer" mark={<IconMark icon="people" />} title={t("customer")} lead={inParts ? t("needCustomer") : t("optional")} onPress={() => router.push("/sell/customer")} last={<Icon name="chevron" size={14} c={color.faint} />} />
            ),
          ]}
        </Rows>

        {inParts ? (
          <>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <SumField label={t("markup")} value={cart.markup} onChange={(markup) => cart.change({ markup })} style={{ flex: 1 }} />
              <SumField label={t("downPayment")} value={cart.downPayment} onChange={(downPayment) => cart.change({ downPayment })} style={{ flex: 1 }} />
            </View>
            {(parseUzs(cart.downPayment) ?? 0n) > 0n && <Methods label={t("downMethod")} items={AT_TILL} chosen={cart.downMethod} onChoose={(downMethod) => cart.change({ downMethod })} />}
            <View style={{ gap: 10 }}>
              <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
                {t("count")}
              </Txt>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Stepper label={t("count")} value={cart.count} max={MAX_INSTALLMENTS} onChange={(count) => cart.change({ count })} />
                <View style={{ flex: 1, overflow: "hidden", paddingLeft: gap.screen, marginLeft: -gap.screen }}>
                  <Chips items={COUNTS.map((key) => ({ key, label: key }))} chosen={String(cart.count) as (typeof COUNTS)[number]} onChoose={(n) => cart.change({ count: Number(n) })} />
                </View>
              </View>
            </View>
            <DayStrip label={t("firstDue")} from={addDays(businessDate(), 1)} to={addMonthsClamped(businessDate(), 12)} chosen={cart.firstDue} onChoose={(firstDue) => cart.change({ firstDue })} />
            {asked.error ? <Notice>{error(asked.error)!}</Notice> : quote && <Quote q={quote} faded={!fresh} />}
          </>
        ) : (
          <Methods label={t("method")} items={AT_TILL} chosen={cart.method} onChoose={(method) => cart.change({ method })} />
        )}

        {cart.sold.length > 0 && (
          <View style={{ gap: 10 }}>
            <Notice kind="warn">{[e("serialSold"), ...cart.sold.map((s) => `${s.serial}: ${t("soldIn", { number: s.number, date: formatDate(s.date) })}`)].join("\n")}</Notice>
            <Rows>{[<Row key="resell" title={<Txt v="sub">{t("resell")}</Txt>} last={<Toggle label={t("resell")} on={cart.resell} onChange={(resell) => cart.change({ resell })} />} />]}</Rows>
          </View>
        )}
        {problem && <Notice>{problem}</Notice>}
        <Button label={act.isPending ? t("completing") : inParts ? t("completeInstallment") : t("completeCash")} icon="check" busy={act.isPending} disabled={!ready} onPress={sell} />
      </Scroller>
    </>
  );
}

// What the customer will pay and when.
function Quote({ q, faded }: { q: Answer<"quote">; faded: boolean }) {
  const t = useTranslations("pos");
  const m = useTranslations("mobile");
  const { calc } = q;
  const monthly = calc.items.find((i) => i.seq === 1)!.amount;
  return (
    <View style={{ gap: 12, opacity: faded ? 0.45 : 1 }}>
      <View style={[styles.quote, gradient("linear-gradient(150deg, #33264f, #1d1a27 62%)")]}>
        <View style={{ gap: 2 }}>
          <Txt v="sub" c={color.dim}>
            {m("monthly")}
          </Txt>
          <Sum v="hero" value={monthly} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Txt v="small" c={color.dim}>
              {t("totalWithMarkup")}
            </Txt>
            <Sum value={calc.total} />
          </View>
          <Txt v="small" c={color.dim} style={{ textAlign: "right" }}>
            {t("overpayment", { percent: calc.overpaymentPercent })}
            {calc.annualMarkupPercent ? `\n${t("annual", { percent: calc.annualMarkupPercent })}` : ""}
          </Txt>
        </View>
      </View>
      {q.warnings.length > 0 && <Notice kind={q.blocked ? "error" : "warn"}>{`${q.blocked ? t("blocked") : t("warnings")}: ${q.warnings.map((w) => t(`pq294.${w}`)).join("; ")}`}</Notice>}
      <Card style={{ gap: 11 }}>
        {calc.items.map((i) => (
          <View key={i.seq} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <Txt v="sub" c={color.soft} style={{ fontVariant: ["tabular-nums"] }}>
              {i.seq === 0 ? t("down") : `${i.seq}.`} {formatDate(i.dueDate)}
            </Txt>
            <Sum v="sub" value={i.amount} style={{ fontWeight: "600" }} />
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  types: { flexDirection: "row", padding: 4, gap: 4, borderRadius: 18, borderCurve: "continuous", backgroundColor: color.card },
  type: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 14, borderCurve: "continuous" },
  typeOn: { backgroundColor: color.brand, boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.22)" },
  quote: { borderRadius: 24, borderCurve: "continuous", padding: 20, gap: 14, boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.1)" },
});
