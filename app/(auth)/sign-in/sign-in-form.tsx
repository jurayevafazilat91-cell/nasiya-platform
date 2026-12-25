"use client";

import { Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Form, PillField, RoundSubmit, Toggle } from "@/components/form";
import { authClient } from "@/lib/auth-client";
import { type FormState, parseForm, signInInput } from "@/lib/validation";

export function SignInForm() {
  const t = useTranslations("signIn");
  const router = useRouter();

  async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
    const parsed = parseForm(signInInput, formData);
    if (!parsed.ok) return parsed.state;
    const { error } = await authClient.signIn.email(parsed.data);
    if (error?.code === "EMAIL_NOT_VERIFIED") {
      // Right password, but the address was never confirmed: the first link may be lost or too old.
      const again = await authClient.sendVerificationEmail({ email: parsed.data.email, callbackURL: "/app" });
      return { error: again.error ? "tooManyRequests" : "emailNotVerified", values: parsed.values };
    }
    if (error) {
      // One message for a wrong email or password, so accounts cannot be discovered here.
      const key = error.status === 429 ? "tooManyRequests" : error.status === 401 ? "invalidCredentials" : "badRequest";
      return { error: key, values: parsed.values };
    }
    router.push("/app");
    router.refresh();
    return {};
  }

  return (
    <Form action={signIn} className="space-y-3">
      <PillField name="email" label={t("email")} icon={Mail} type="email" autoComplete="email" />
      <PillField name="password" label={t("password")} icon={Lock} type="password" autoComplete="current-password">
        <RoundSubmit label={t("submit")} />
      </PillField>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
        <Toggle name="rememberMe" label={t("remember")} defaultChecked />
        <Link href="/reset-password" className="rounded py-1 text-sm font-medium text-soft transition-colors hover:text-white">
          {t("forgot")}
        </Link>
      </div>
    </Form>
  );
}
