"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { EASE_OUT } from "@/components/motion";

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
    <div className="lg:hidden tight:block">
      <button
        type="button"
        aria-expanded={open}
        aria-label={label}
        onClick={(e) => {
          setTop(e.currentTarget.closest("header")!.getBoundingClientRect().bottom);
          setOpen(!open);
        }}
        className="press grid size-11 place-items-center rounded-lg text-white"
      >
        {open ? <X aria-hidden className="size-6" /> : <MenuIcon aria-hidden className="size-6" />}
      </button>
      {/* Drops out of the top bar and goes back the way it came, a little quicker. */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.15, ease: EASE_OUT } }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
            style={{ top }}
            className="fixed right-(--beside,0px) bottom-0 left-0 z-50 flex flex-col gap-6 overflow-y-auto border-t border-line bg-panel p-5 tight:-mt-2"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
