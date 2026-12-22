"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

// The phone navigation: a full-screen panel below the top bar. It closes when a link is followed
// or Escape is pressed.
export function Menu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(0);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", close);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", close);
      document.body.style.overflow = "";
    };
  }, [open]);
  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-label={label}
        onClick={(e) => {
          setTop(e.currentTarget.closest("header")!.getBoundingClientRect().bottom);
          setOpen(!open);
        }}
        className="grid size-11 place-items-center rounded-lg text-white"
      >
        {open ? <X aria-hidden className="size-6" /> : <MenuIcon aria-hidden className="size-6" />}
      </button>
      {open && (
        <div
          onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
          style={{ top }}
          className="reveal fixed inset-x-0 bottom-0 z-50 flex flex-col gap-6 overflow-y-auto border-t border-line bg-panel p-5"
        >
          {children}
        </div>
      )}
    </div>
  );
}
