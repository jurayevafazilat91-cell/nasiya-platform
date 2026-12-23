import { getTranslations } from "next-intl/server";
import { Field, Form, Select, Submit, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Card, CardHeader } from "@/components/ui";
import { ROUNDING_UNITS } from "@/lib/installments";
import { formatUzs } from "@/lib/money";
import { customerMessagingEnabled } from "@/server/adapters/notify";
import { requireMember } from "@/server/auth/session";
import { getStoreSettings } from "@/server/services/settings";
import { updateStoreSettingsAction } from "./actions";
import { ChangePasswordForm } from "./change-password-form";

// Everything a store can set (PRD K-1): contacts on receipts and contracts, instalment rules,
// reminders, and the seller's own password.
export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const [t, s] = await Promise.all([getTranslations("settings"), getStoreSettings(member)]);

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} />
      <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <Form action={updateStoreSettingsAction.bind(null, slug)}>
            <CardHeader title={t("contacts")} subtitle={t("contactsLead")} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field name="storeName" label={t("storeName")} defaultValue={member.tenant.name} />
              <Field name="storePhone" label={t("storePhone")} type="tel" defaultValue={s.phone} />
              <Field name="storeAddress" label={t("storeAddress")} defaultValue={s.address} />
              <Field name="telegram" label={t("telegram")} defaultValue={s.telegram} />
            </div>

            <div className="border-t border-line pt-5">
              <CardHeader title={t("installments")} subtitle={t("installmentsLead")} />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select name="roundingUnit" label={t("roundingUnit")} options={ROUNDING_UNITS.map((u) => ({ value: String(u), label: `${formatUzs(u)} UZS` }))} defaultValue={String(s.roundingUnit)} />
              <Field name="discountLimitPercent" label={t("discountLimit")} inputMode="numeric" defaultValue={String(s.discountLimitPercent)} hint={t("discountLimitHint")} />
              <Select name="pq294Mode" label={t("pq294Mode")} options={["warn", "block"].map((m) => ({ value: m, label: t(`pq294Modes.${m}`) }))} defaultValue={s.pq294Mode} hint={t("pq294Hint")} />
              <Field name="bhm" label={t("bhm")} inputMode="numeric" defaultValue={String(s.bhm)} hint={t("bhmHint")} />
            </div>

            <div className="border-t border-line pt-5">
              <CardHeader title={t("reminders")} subtitle={t("remindersLead")} />
            </div>
            <Toggle name="reminders" label={t("remindersSend")} defaultChecked={s.reminders} />
            {!customerMessagingEnabled() && <p className="rounded-xl bg-warn/10 px-4 py-3 text-xs text-warn">{t("messagingOff")}</p>}
            <Submit>{t("save")}</Submit>
          </Form>
        </Card>
        <Card>
          <CardHeader title={t("password")} subtitle={t("passwordLead")} />
          <ChangePasswordForm />
        </Card>
      </div>
    </>
  );
}
