import SegmentedControl from "@expo/ui/community/segmented-control";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { ROUNDING_UNITS } from "@/lib/installments";
import { formatUzs } from "@/lib/money";
import { formatCard } from "@/lib/reminder";
import { Chips } from "~/components/chips";
import { Field } from "~/components/field";
import { FormPage } from "~/components/form-page";
import { Txt } from "~/components/txt";
import { Page, Rows, Section, ToggleRow } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { enter } from "~/lib/session";
import { color } from "~/lib/theme";
import { useForm } from "~/lib/use-form";
import { useAct, useStore } from "~/lib/use-store";

const MODES = ["warn", "block"] as const;

export default function StoreSettings() {
  const t = useTranslations("settings");
  const asked = useStore("settings", {});
  return (
    <>
      <Stack.Screen options={{ title: t("title") }} />
      {asked.data ? <SettingsForm s={asked.data} /> : <Page asked={asked}>{() => null}</Page>}
    </>
  );
}

function SettingsForm({ s }: { s: Answer<"settings"> }) {
  const t = useTranslations("settings");
  const a = useTranslations("assistant");
  const g = useTranslations("goods");
  const r = useTranslations("receipt");
  const act = useAct("saveSettings");
  const { form, setForm, bind } = useForm(
    { storeName: s.name, storePhone: s.phone, storeAddress: s.address, telegram: s.telegram, discountLimitPercent: String(s.discountLimitPercent), roundingUnit: String(s.roundingUnit), card: formatCard(s.card) },
    act.error,
  );
  const [pq294Mode, setMode] = useState(s.pq294Mode);
  const [reminders, setReminders] = useState(s.reminders);

  async function submit() {
    await act.mutateAsync({ ...form, pq294Mode, reminders: reminders ? "on" : "" });
    await enter().catch(() => {}); // the store's name stands on other screens
    router.back();
  }

  return (
    <FormPage act={act} submit={submit} label={t("save")}>
      <Section title={t("contacts")}>
        <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
          {t("contactsLead")}
        </Txt>
        <Field label={t("storeName")} {...bind("storeName")} autoComplete="off" />
        <Field label={t("storePhone")} {...bind("storePhone")} keyboardType="phone-pad" autoComplete="off" />
        <Field label={t("storeAddress")} {...bind("storeAddress")} autoComplete="off" />
        <Field label={t("telegram")} {...bind("telegram")} autoCapitalize="none" autoCorrect={false} autoComplete="off" />
        <Field label={t("card")} hint={t("cardHint")} {...bind("card")} onChangeText={(text) => setForm({ ...form, card: formatCard(text.replace(/\D/g, "").slice(0, 16)) })} inputMode="numeric" autoComplete="off" style={{ fontVariant: ["tabular-nums"] }} />
      </Section>
      <Section title={t("installments")}>
        <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
          {t("installmentsLead")}
        </Txt>
        <View style={{ gap: 7 }}>
          <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
            {t("roundingUnit")}
          </Txt>
          <Chips items={ROUNDING_UNITS.map((unit) => ({ key: String(unit), label: formatUzs(unit) }))} chosen={form.roundingUnit} onChoose={(roundingUnit) => setForm({ ...form, roundingUnit })} />
        </View>
        <Field label={t("discountLimit")} hint={t("discountLimitHint")} {...bind("discountLimitPercent")} inputMode="numeric" maxLength={3} />
        <View style={{ gap: 7 }}>
          <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
            {t("pq294Mode")}
          </Txt>
          <SegmentedControl values={MODES.map((x) => t(`pq294Modes.${x}`))} selectedIndex={MODES.indexOf(pq294Mode)} appearance="dark" tintColor={color.brand} onChange={(e) => setMode(MODES[e.nativeEvent.selectedSegmentIndex])} style={{ height: 44 }} />
          <Txt v="small" c={color.faint} style={{ paddingHorizontal: 4 }}>
            {t("pq294Hint", { cap: formatUzs(s.cap), bhm: formatUzs(s.bhm) })}
          </Txt>
        </View>
      </Section>
      <Section title={t("reminders")}>
        <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
          {s.bot ? t("remindersLead") : t("messagingOff")}
        </Txt>
        <Rows>
          <ToggleRow label={t("remindersSend")} on={reminders} onChange={setReminders} />
        </Rows>
      </Section>
      <Section title="Tally AI">
        {[a("free.privacy"), a("botPrivacy"), r("privacy"), g("privacy")].map((text) => (
          <Txt key={text} v="small" c={color.faint} style={{ paddingHorizontal: 4 }}>
            {text}
          </Txt>
        ))}
      </Section>
    </FormPage>
  );
}
