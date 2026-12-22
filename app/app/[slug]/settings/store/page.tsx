import { getTranslations } from "next-intl/server";
import { Field, Form, Select, Submit, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Card, CardHeader } from "@/components/ui";
import { ROUNDING_UNITS } from "@/lib/installments";
import { formatUzs } from "@/lib/money";
import { customerMessagingEnabled } from "@/server/adapters/notify";
import { requirePermission } from "@/server/auth/session";
import { getStoreSettings } from "@/server/services/settings";
import { updateStoreSettingsAction } from "../actions";

// Store settings (PRD K-1): contacts on receipts and contracts, rounding, discount limit,
// PQ-294 mode, storefront and customer reminders.
export default async function StoreSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requirePermission(slug, "store.settings");
  const [t, s] = await Promise.all([getTranslations("storeSettings"), getStoreSettings(member)]);
  const messaging = customerMessagingEnabled();

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} />
      <Card className="mt-4 max-w-3xl">
        <Form action={updateStoreSettingsAction.bind(null, slug)}>
          <CardHeader title={t("contacts")} subtitle={t("contactsLead")} />
          <Field name="storeName" label={t("storeName")} defaultValue={member.tenant.name} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field name="storePhone" label={t("storePhone")} type="tel" defaultValue={s.phone} />
            <Field name="telegram" label={t("telegram")} defaultValue={s.telegram} />
          </div>
          <Field name="storeAddress" label={t("storeAddress")} defaultValue={s.address} />

          <div className="border-t border-line pt-5">
            <CardHeader title={t("installments")} subtitle={t("installmentsLead")} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select name="roundingUnit" label={t("roundingUnit")} options={ROUNDING_UNITS.map((u) => ({ value: String(u), label: `${formatUzs(u)} UZS` }))} defaultValue={String(s.roundingUnit)} />
            <Field name="discountLimitPercent" label={t("discountLimit")} inputMode="numeric" defaultValue={String(s.discountLimitPercent)} hint={t("discountLimitHint")} />
            <Select name="pq294Mode" label={t("pq294Mode")} options={["warn", "block"].map((m) => ({ value: m, label: t(`pq294Modes.${m}`) }))} defaultValue={s.pq294Mode} hint={t("pq294Hint")} />
          </div>

          <div className="border-t border-line pt-5">
            <CardHeader title={t("customers")} />
          </div>
          <Toggle name="storefront" label={t("storefront")} defaultChecked={s.storefront} />
          <Toggle name="reminders" label={t("reminders")} defaultChecked={s.reminders} />
          {!messaging && <p className="rounded-xl bg-warn/10 px-4 py-3 text-xs text-warn">{t("messagingOff")}</p>}
          <p className="text-xs text-dim">{t("storefrontHint", { path: `/s/${slug}` })}</p>
          <Submit>{t("save")}</Submit>
        </Form>
      </Card>
    </>
  );
}
