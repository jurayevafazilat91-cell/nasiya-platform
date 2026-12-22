import type { ReactNode } from "react";
import { Reveal } from "@/components/motion";
import { TopBar } from "@/components/top-bar";

// Layout only: each page checks the session itself. The form sits in the landing page's light.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[radial-gradient(35%_520px_at_50%_0,#3c394d,#33303f_35%,#211f2c_65%,transparent),linear-gradient(#1c1b22,#141318_60%)]">
      <TopBar />
      <span aria-hidden className="arc top-60 size-[876px] bg-[radial-gradient(circle_at_50%_0,#201a32,#1b1628_35%,transparent_60%)]" />
      <main className="relative px-4 py-10 lg:py-16">
        <Reveal className="frame-light relative mx-auto max-w-md">
          <div className="card relative p-6 sm:p-8">{children}</div>
        </Reveal>
      </main>
    </div>
  );
}
