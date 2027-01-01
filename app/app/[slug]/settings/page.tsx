import { getTranslations } from "next-intl/server";
import { changePinAction } from "@/app/(auth)/lock/actions";
import { Field, Form, PinField, Select, Submit, Toggle } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { PortalLink } from "@/components/portal-link";
import { Card, CardHeader } from "@/components/ui";
import { businessDate } from "@/lib/dates";
import { ROUNDING_UNITS } from "@/lib/installments";
import { formatUzs } from "@/lib/money";
import { formatCard } from "@/lib/reminder";
import { titled } from "@/lib/title";
import { requireMember } from "@/server/auth/session";
import { inTenant } from "@/server/services/context";
import { getStoreSettings, pq294Rules } from "@/server/services/settings";
import { botStatus } from "@/server/services/telegram";
import { connectBotAction, disconnectBotAction, issueSellerLinkAction, unlinkSellerAction, updateStoreSettingsAction } from "./actions";
import { ChangePasswordForm } from "./change-password-form";

export const generateMetadata = titled("settings.title");

// Everything a store can set (PRD K-1): contacts on receipts and contracts, instalment rules,
// reminders, the Telegram bot, and the seller's own code and password.
export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const [t, pin, tally, goods, s, bot, rules] = await Promise.all([getTranslations("settings"), getTranslations("pin"), getTranslations("assistant"), getTranslations("goods"), getStoreSettings(member), botStatus(member), inTenant(member, (tx) => pq294Rules(tx, businessDate()))]);

  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} />
      <div className="mt-4 grid grid-cols-1 items-start gap-4 wide:grid-cols-3">
        <Card className="wide:col-span-2">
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
              <Select name="pq294Mode" label={t("pq294Mode")} options={["warn", "block"].map((m) => ({ value: m, label: t(`pq294Modes.${m}`) }))} defaultValue={s.pq294Mode} hint={t("pq294Hint", { cap: formatUzs(rules.bhm * BigInt(rules.maxBhm)), bhm: formatUzs(rules.bhm) })} />
            </div>

            <div className="border-t border-line pt-5">
              <CardHeader title={t("reminders")} subtitle={t("remindersLead")} />
            </div>
            <Toggle name="reminders" label={t("remindersSend")} defaultChecked={s.reminders} />
            <Field name="card" label={t("card")} inputMode="numeric" autoComplete="off" defaultValue={formatCard(s.card)} hint={t("cardHint")} />
            {!bot && <p className="rounded-xl bg-warn/10 px-4 py-3 text-xs text-warn">{t("messagingOff")}</p>}
            <Submit>{t("save")}</Submit>
          </Form>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title={t("bot")} subtitle={t("botLead")} />
            {bot ? (
              <div className="space-y-5">
                <a href={`https://t.me/${bot.username}`} target="_blank" rel="noreferrer" className="block break-words text-sm font-medium hover:underline">
                  @{bot.username}
                </a>
                {!s.reminders && <p className="rounded-xl bg-warn/10 px-4 py-3 text-xs text-warn">{t("botRemindersOff")}</p>}
                <div className="space-y-3 border-t border-line pt-5">
                  <h3 className="text-sm font-medium text-soft">{t("botList")}</h3>
                  <p className="text-xs text-dim">{t(bot.sellerLinked ? "botListOn" : "botListLead")}</p>
                  {bot.sellerLinked ? (
                    <Form action={unlinkSellerAction.bind(null, slug)}>
                      <Submit compact>{t("botListStop")}</Submit>
                    </Form>
                  ) : (
                    <PortalLink kind="telegram" action={issueSellerLinkAction.bind(null, slug)} />
                  )}
                </div>
                <Form action={disconnectBotAction.bind(null, slug)} className="border-t border-line pt-5">
                  <Submit compact>{t("botDisconnect")}</Submit>
                </Form>
              </div>
            ) : (
              <Form action={connectBotAction.bind(null, slug)}>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-dim">
                  <li>{t("botStep1")}</li>
                  <li>{t("botStep2")}</li>
                  <li>{t("botStep3")}</li>
                </ol>
                <Field name="botToken" label={t("botToken")} type="password" autoComplete="off" />
                <Submit>{t("botConnect")}</Submit>
              </Form>
            )}
          </Card>
          <Card>
            <CardHeader title={pin("cabinet")} subtitle={pin("cabinetLead")} />
            <Form action={changePinAction}>
              <PinField name="currentPin" label={pin("current")} />
              <PinField name="pin" label={pin("new")} hint={pin("hint")} />
              <PinField name="pinAgain" label={pin("again")} />
              <Submit>{pin("change")}</Submit>
            </Form>
          </Card>
          <Card>
            <CardHeader title={t("password")} subtitle={t("passwordLead")} />
            <ChangePasswordForm />
          </Card>
          {/* Where the assistant's questions go (D-054): its own window stays free of text. */}
          <Card>
            <CardHeader title="Tally AI" subtitle={tally("open")} />
            <div className="space-y-2.5 text-xs leading-relaxed text-dim">
              <p>{tally("free.privacy")}</p>
              <p>{tally("voice.privacy")}</p>
              <p>{goods("privacy")}</p>
              <p>{tally("botPrivacy")}</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
