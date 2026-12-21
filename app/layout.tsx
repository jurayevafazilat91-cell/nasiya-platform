import type { Metadata } from "next";
import { Mulish } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { MotionProvider } from "@/components/motion";
import "./globals.css";

const mulish = Mulish({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-mulish", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("title"), description: t("description") };
}

// Each section renders its own dark TopBar (store pages put their navigation in it).
export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={mulish.variable}>
      <body>
        <NextIntlClientProvider>
          <MotionProvider>
            <div className="mx-auto max-w-[1360px] p-2 pb-10 sm:p-4 sm:pb-14">{children}</div>
          </MotionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
