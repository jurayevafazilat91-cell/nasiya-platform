"use client";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    const apply = () => {
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch {}
    };
    // View transition gives a soft crossfade where supported.
    if ("startViewTransition" in document && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      (document as Document & { startViewTransition: (cb: () => void) => void }).startViewTransition(apply);
    } else apply();
  }
  return (
    <button onClick={toggle} className="icon-btn" aria-label="Tungi/kunduzgi rejim">
      <Sun className="size-5 dark:hidden" />
      <Moon className="size-5 hidden dark:block" />
    </button>
  );
}
