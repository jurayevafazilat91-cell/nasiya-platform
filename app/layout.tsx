import type { Metadata } from "next";
import { Unbounded, Onest, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const display = Unbounded({ variable: "--font-unbounded", subsets: ["latin", "latin-ext", "cyrillic"] });
const sans = Onest({ variable: "--font-onest", subsets: ["latin", "latin-ext", "cyrillic"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Bozor — hamma narsa bir joyda", template: "%s · Bozor" },
  description: "Elektronika, kiyim, poyabzal, uy va go'zallik mahsulotlari. O'zbekiston bo'ylab yetkazib berish.",
};

const themeScript = `(function(){try{var t=localStorage.getItem("theme");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="uz"
      data-theme="light"
      suppressHydrationWarning
      className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-bg text-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
