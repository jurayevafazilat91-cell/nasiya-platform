import type { ReactNode } from "react";
import { IdleLock } from "@/components/idle-lock";

// Each page checks access itself (server/auth/session.ts); this only closes what is left open on the screen.
export default function CabinetLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <IdleLock />
    </>
  );
}
