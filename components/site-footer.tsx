import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LocalePicker, Logo } from "@/components/top-bar";

// Foot of the public pages (landing, plans).
export async function SiteFooter() {
  const [t, nav] = await Promise.all([getTranslations("footer"), getTranslations("nav")]);
  const groups = [
    {
      title: t("product"),
      links: [
        { href: "/#how", label: t("how") },
        { href: "/#features", label: nav("features") },
        { href: "/#benefits", label: nav("benefits") },
        { href: "/pricing", label: nav("pricing") },
      ],
    },
    {
      title: t("account"),
      links: [
        { href: "/sign-up", label: nav("signUp") },
        { href: "/sign-in", label: nav("signIn") },
        { href: "/sign-in/staff", label: nav("staff") },
      ],
    },
  ];
  return (
    <footer className="relative mx-auto grid max-w-[1200px] grid-cols-2 gap-10 px-4 pt-14 pb-10 text-sm font-light text-soft sm:grid-cols-[1fr_auto_auto] sm:gap-x-20 xl:px-0">
      <div className="col-span-2 flex flex-col items-start gap-4 sm:col-span-1">
        <Logo />
        <p className="max-w-[28ch] text-dim text-pretty">{t("about")}</p>
        <LocalePicker />
      </div>
      {groups.map((g) => (
        <nav key={g.title} aria-label={g.title}>
          <p className="text-dim">{g.title}</p>
          <ul className="mt-2">
            {g.links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-block rounded py-1.5 transition-colors hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </footer>
  );
}
