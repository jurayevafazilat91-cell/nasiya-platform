import { randomUUID } from "expo-crypto";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { formatUzs, parseUzs } from "@/lib/money";
import { CloseButton } from "~/components/close-button";
import { Field } from "~/components/field";
import { Icon, type IconName } from "~/components/icon";
import { Txt } from "~/components/txt";
import { Button, buzz, Notice, Page, Press, Scroller, tap } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { color, gap } from "~/lib/theme";
import { useAct, useErrorText, useStore } from "~/lib/use-store";

const METHODS = { cash: "cash", card: "card", transfer: "transfer", credit: "wallet" } as const satisfies Record<string, IconName>;
type Method = keyof typeof METHODS;

// Taking a payment (USER_FLOWS 7): the sum, how it was paid, one button.
export default function Pay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("agreements");
  const asked = useStore("agreement", { id });
  return (
    <>
      <Stack.Screen options={{ title: t("pay"), headerLeft: () => <CloseButton /> }} />
      {asked.data ? <Form d={asked.data} /> : <Page asked={asked}>{() => null}</Page>}
    </>
  );
}

function Form({ d }: { d: Answer<"agreement"> }) {
  const t = useTranslations("agreements");
  const c = useTranslations("common");
  const o = useTranslations("overview");
  const { formError, fieldError } = useErrorText();
  const act = useAct("recordPayment");
  // One key for one opening of this page: pressed again after a lost answer, nothing is written twice.
  const [idempotencyKey] = useState(randomUUID);
  const next = d.schedule.find((i) => i.paid < i.amount);
  const nextSum = next ? next.amount - next.paid : 0n;
  const [amount, setAmount] = useState(formatUzs(d.overdue > 0n ? d.overdue : nextSum));
  const [method, setMethod] = useState<Method>("cash");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const typed = parseUzs(amount);
  const quick = [
    { label: t("overdue"), value: d.overdue },
    { label: t("nextDue"), value: d.overdue > 0n ? 0n : nextSum },
    { label: t("remaining"), value: d.remaining },
  ].filter((q) => q.value > 0n);

  if (act.data) {
    const id = act.data.id;
    return (
      <View style={styles.done}>
        <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.tick}>
          <Icon name="check" size={46} c={color.up} />
        </Animated.View>
        <Txt v="heading" role="status" style={{ textAlign: "center" }}>
          {o("taken", { sum: amount })}
        </Txt>
        <Txt c={color.dim}>{d.customerName}</Txt>
        <View style={{ alignSelf: "stretch", gap: 10, marginTop: 26 }}>
          <Button
            label={o("receipt")}
            onPress={() => {
              router.back();
              router.push({ pathname: "/payment/[id]", params: { id } });
            }}
          />
          <Button kind="quiet" label={o("payClose")} onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const problem = formError(act.error);
  const wrong = fieldError(act.error, "amount");
  return (
      <Scroller contentContainerStyle={{ padding: gap.screen, paddingBottom: 48, gap: 22 }}>
        <View style={{ alignItems: "center", gap: 4, paddingTop: 10 }}>
          <Txt v="sub" c={color.dim}>
            {d.customerName} · №{d.agreement.number}
          </Txt>
          <TextInput
              accessibilityLabel={t("amount")}
              value={amount}
              onChangeText={(text) => {
                const value = parseUzs(text.replace(/\D/g, "").slice(0, 15));
                setAmount(value === null ? "" : formatUzs(value));
              }}
              autoFocus
              inputMode="numeric"
              keyboardType="number-pad"
              keyboardAppearance="dark"
              placeholder="0"
              placeholderTextColor={color.faint}
              selectionColor={color.brandSoft}
              style={styles.amount}
            />
          <Txt v="sub" c={color.faint}>
            UZS
          </Txt>
          {wrong && (
            <Txt v="sub" role="alert" c={color.down}>
              {wrong}
            </Txt>
          )}
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          {quick.map((q) => {
            const on = typed === q.value;
            return (
              <Press
                key={q.label}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  tap();
                  setAmount(formatUzs(q.value));
                }}
                style={[styles.quick, on && styles.on]}
              >
                <Txt v="small" c={color.dim}>
                  {q.label}
                </Txt>
                <Txt v="strong" numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ["tabular-nums"] }}>
                  {formatUzs(q.value)}
                </Txt>
              </Press>
            );
          })}
        </View>

        <View style={{ gap: 10 }}>
          <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
            {t("method")}
          </Txt>
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {(Object.keys(METHODS) as Method[]).map((key) => {
              const on = key === method;
              return (
                <Press
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    tap();
                    setMethod(key);
                  }}
                  style={[styles.method, on && styles.on]}
                >
                  <Icon name={METHODS[key]} size={20} c={on ? color.brandPale : color.faint} />
                  <Txt v="sub" c={on ? color.text : color.soft} numberOfLines={1} style={{ flex: 1, fontWeight: "600" }}>
                    {c(`methods.${key}`)}
                  </Txt>
                </Press>
              );
            })}
          </View>
        </View>

        {(method === "card" || method === "transfer") && <Field label={t("reference")} value={reference} onChangeText={setReference} error={fieldError(act.error, "reference")} />}
        <Field label={o("payNote")} value={note} onChangeText={setNote} error={fieldError(act.error, "note")} />

        {problem && <Notice>{problem}</Notice>}
        <Button
          label={t("paySubmit")}
          icon="check"
          busy={act.isPending}
          disabled={!typed}
          onPress={() => act.mutate({ agreementId: d.agreement.id, amount, method, reference, note, idempotencyKey }, { onSuccess: () => buzz("Success"), onError: () => buzz("Error") })}
        />
        <Txt v="small" c={color.faint} style={{ textAlign: "center" }}>
          {t("payLead")}
        </Txt>
      </Scroller>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 46, fontWeight: "700", letterSpacing: -1.5, color: color.text, fontVariant: ["tabular-nums"], alignSelf: "stretch", textAlign: "center", padding: 0, outlineWidth: 0 },
  quick: { flex: 1, gap: 2, borderRadius: 16, borderCurve: "continuous", backgroundColor: color.card, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1.5, borderColor: "transparent" },
  method: { width: "48%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, borderRadius: 16, borderCurve: "continuous", backgroundColor: color.card, paddingHorizontal: 15, borderWidth: 1.5, borderColor: "transparent" },
  on: { borderColor: color.brandSoft, backgroundColor: "#6d40d22e" },
  done: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  tick: { width: 104, height: 104, borderRadius: 52, backgroundColor: "#35b88b26", alignItems: "center", justifyContent: "center", marginBottom: 18 },
});
