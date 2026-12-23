"use client";

import { type ReactNode, useEffect, useState } from "react";
import { VISIT_COOKIE } from "@/lib/dashboard";

// Also remembered in the page: going back shows the cached first page again, and it must not replay.
let played = false;

// The dashboard's entrance plays once per browser session (globals.css `.first-visit`); it is opened
// dozens of times a day, so afterwards it only fades in. The server reads the session cookie, so
// the right version is there from the first frame.
export function FirstVisit({ first, children }: { first: boolean; children: ReactNode }) {
  const [play] = useState(() => first && !played);
  useEffect(() => {
    played = true;
    document.cookie = `${VISIT_COOKIE}=1; path=/app; SameSite=Lax`;
  }, []);
  return <div className={play ? "first-visit" : "revisit"}>{children}</div>;
}
