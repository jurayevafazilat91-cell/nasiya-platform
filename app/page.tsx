import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/server/auth/session";

export default async function Home() {
  const [t, session] = await Promise.all([getTranslations("home"), getSession()]);
  return (
    <section className="max-w-2xl space-y-6 py-8">
      <h1 className="text-4xl font-semibold tracking-tight text-balance">{t("title")}</h1>
      <p className="text-lg text-stone-600 text-pretty">{t("lead")}</p>
      <Link
        href={session ? "/app" : "/sign-up"}
        className="inline-block rounded-md bg-brand-700 px-5 py-3 font-medium text-white hover:bg-brand-800"
      >
        {session ? t("ctaSignedIn") : t("cta")}
      </Link>
      <ul className="space-y-3 pt-4 text-stone-700">
        {(["schedule", "roles", "audit"] as const).map((key) => (
          <li key={key} className="border-l-2 border-brand-600 pl-3">
            {t(`points.${key}`)}
          </li>
        ))}
      </ul>
    </section>
  );
}
