import type { Metadata } from "next";
import { Host_Grotesk, Onest, Red_Hat_Display } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { MotionProvider } from "@/components/motion";
import "./globals.css";

// Headings and text of the reference design. Neither has Cyrillic, so Russian falls back to Onest;
// their generated Arial fallback is off, or it would take the Cyrillic letters first.
const host = Host_Grotesk({ subsets: ["latin"], variable: "--font-host", display: "swap", adjustFontFallback: false });
const redHat = Red_Hat_Display({ subsets: ["latin"], variable: "--font-red-hat", display: "swap", adjustFontFallback: false });
const onest = Onest({ subsets: ["cyrillic"], variable: "--font-onest", display: "swap", preload: false });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: { default: t("title"), template: "%s · Nasiya" }, description: t("description") };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} data-scroll-behavior="smooth" className={`${host.variable} ${redHat.variable} ${onest.variable}`}>
      <body>
        <NextIntlClientProvider>
          <MotionProvider>{children}</MotionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
