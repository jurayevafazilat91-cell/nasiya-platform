"use client";

import { Lock } from "lucide-react";
import { useEffect } from "react";

// Closes the cabinet when nobody has touched it for 15 minutes (DECISIONS D-052). The server stops answering such a
// session by itself (server/auth/pin.ts); this takes what is on the screen away too.

const IDLE = 15 * 60_000;
const TELL = 2 * 60_000;
const KEY = "nasiya:active"; // when the seller last did something, in any tab

// Both are gone after a full page load.
let inside = false;
let leaving = false;

function lock() {
  if (leaving) return;
  leaving = true;
  document.body.style.visibility = "hidden";
  localStorage.setItem(KEY, "0"); // the other tabs follow
  const next = encodeURIComponent(location.pathname + location.search);
  // A full page load: nothing of the cabinet stays in memory for the Back button.
  fetch("/api/pin", { method: "DELETE" })
    .catch(() => {})
    .finally(() => location.replace(`/lock?next=${next}`));
}

export function IdleLock() {
  useEffect(() => {
    inside = true;
    let noted = Date.now();
    let told = noted;
    localStorage.setItem(KEY, String(noted)); // the server has just let this page through
    const check = () => {
      if (Date.now() - Number(localStorage.getItem(KEY)) >= IDLE) lock();
    };
    const active = () => {
      const now = Date.now();
      if (now - noted < 5_000) return;
      check();
      if (leaving) return;
      noted = now;
      localStorage.setItem(KEY, String(now));
      // Typing a long sale asks the server for nothing, so it is told that the seller is here.
      if (now - told < TELL) return;
      told = now;
      fetch("/api/pin", { method: "POST" }).then((r) => r.status === 401 && lock(), () => {});
    };
    const restored = (e: PageTransitionEvent) => e.persisted && location.reload(); // kept by the browser for the Back button
    const inputs = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;
    const timer = setInterval(check, 10_000);
    for (const name of inputs) addEventListener(name, active, { passive: true });
    addEventListener("storage", check);
    addEventListener("focus", check);
    addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      for (const name of inputs) removeEventListener(name, active);
      removeEventListener("storage", check);
      removeEventListener("focus", check);
      removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return null;
}

export function LockButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={lock} aria-label={label} title={label} className="btn size-9 p-0">
      <Lock aria-hidden className="size-4" />
    </button>
  );
}

// On the page that asks for the code. When the server sends the seller here from inside the cabinet without a full
// page load, the pages seen before are still in the router's memory and Back would show them: load once more.
export function FreshPage() {
  useEffect(() => {
    if (inside) location.reload();
  }, []);
  return null;
}
