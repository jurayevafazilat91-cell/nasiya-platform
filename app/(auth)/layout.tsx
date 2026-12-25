import type { ReactNode } from "react";
import { Silk } from "@/components/silk";
import { LocalePicker, Logo } from "@/components/top-bar";
import { AuthCard } from "./auth-card";

// Layout only: each page checks the session itself. One pane of glass over moving silk; the way home
// and the language are all that is left of the top bar.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <Silk />
      <header className="flex h-[68px] items-center justify-between px-4 sm:px-8">
        <Logo />
        <LocalePicker />
      </header>
      <main className="grid flex-1 place-items-center px-4 pt-2 pb-6 [@media(min-height:860px)]:pb-[68px]">
        <AuthCard>{children}</AuthCard>
      </main>
    </div>
  );
}
