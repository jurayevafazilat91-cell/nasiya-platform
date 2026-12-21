import type { ReactNode } from "react";

// Layout only: each page checks the session itself.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">{children}</div>
  );
}
