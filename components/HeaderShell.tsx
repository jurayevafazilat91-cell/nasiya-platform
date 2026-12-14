"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

export function HeaderShell({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header
      className={cn(
        "sticky top-0 z-40 transition-[background-color,box-shadow] duration-300",
        scrolled ? "bg-bg/80 shadow-[0_1px_0_var(--line)] backdrop-blur-xl" : "bg-bg",
      )}
    >
      {children}
    </header>
  );
}
