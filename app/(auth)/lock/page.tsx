import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { signOut } from "@/app/actions";
import { Form, PinField, Submit } from "@/components/form";
import { FreshPage } from "@/components/idle-lock";
import { titled } from "@/lib/title";
import { cabinetPath } from "@/lib/validation";
import { getPinState } from "@/server/auth/session";
import { AuthPage } from "../auth-page";
import { createPinAction, openAction, resetPinAction, sendPinResetAction } from "./actions";

export const generateMetadata = titled("pin.title");

// Between signing in and the cabinet (DECISIONS D-052): choose the code, type it, ask for a letter when it is
// forgotten (?forgot), or choose a new one from the letter (?token=…, which needs no session).
export default async function LockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, nav, { token, forgot, next }] = await Promise.all([getTranslations("pin"), getTranslations("nav"), searchParams]);
  const choose = (
    <>
      <PinField name="pin" label={t("new")} hint={t("hint")} />
      <PinField name="pinAgain" label={t("again")} />
      <Submit>{t("save")}</Submit>
    </>
  );
  if (typeof token === "string") {
    return (
      <AuthPage title={t("newTitle")} lead={t("newLead")} href="/lock" link={t("back")}>
        <Form action={resetPinAction.bind(null, token)}>{choose}</Form>
      </AuthPage>
    );
  }

  const state = await getPinState();
  const path = cabinetPath(next);
  if (state === "open") redirect(path);
  const leave = (
    <form action={signOut} className="text-center">
      <button className="rounded py-1 text-sm font-medium text-soft transition-colors hover:text-white">{nav("signOut")}</button>
    </form>
  );
  if (state === "none") {
    return (
      <AuthPage title={t("createTitle")} lead={t("createLead")} more={leave}>
        <Form action={createPinAction.bind(null, path)}>{choose}</Form>
      </AuthPage>
    );
  }
  if (forgot !== undefined) {
    return (
      <AuthPage title={t("forgotTitle")} lead={t("forgotLead")} href="/lock" link={t("back")}>
        <Form action={sendPinResetAction}>
          <Submit>{t("send")}</Submit>
        </Form>
      </AuthPage>
    );
  }
  return (
    <AuthPage title={t("title")} lead={t("lead")} more={leave} question={t("forgot")} href="/lock?forgot=1" link={t("byEmail")}>
      <FreshPage />
      <Form action={openAction.bind(null, path)}>
        <PinField name="currentPin" label={t("code")} autoSubmit />
        <Submit>{t("open")}</Submit>
      </Form>
    </AuthPage>
  );
}
