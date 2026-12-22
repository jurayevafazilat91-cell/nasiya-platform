"use client";

import { MotionConfig } from "motion/react";
import type { CSSProperties, ReactNode } from "react";

// Shared motion primitives. MotionConfig turns transforms off for users who ask the OS for
// reduced motion; opacity still fades.

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const SPRING = { type: "spring", bounce: 0.18, duration: 0.45 } as const;

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

// Entrances run in CSS (globals.css `.reveal`, `.stagger`) so server-rendered content shows
// without waiting for hydration.

// Fade-up entrance; `blur` adds the soft focus-in used for page titles.
export function Reveal({
  children,
  className = "",
  delay = 0,
  blur = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  blur?: boolean;
}) {
  return (
    <div className={`reveal ${blur ? "reveal-blur" : ""} ${className}`} style={delay ? { animationDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}

type Tag = "div" | "ul" | "li" | "tbody" | "tr";

// Children wrapped in StaggerItem enter one after another.
export function Stagger({
  as: Component = "div",
  className = "",
  children,
  delay = 0.05,
  step = 0.06,
}: {
  as?: Tag;
  className?: string;
  children: ReactNode;
  delay?: number;
  step?: number;
}) {
  const style = { "--stagger-delay": `${delay}s`, "--stagger-step": `${step}s` } as CSSProperties;
  return (
    <Component className={`stagger ${className}`} style={style}>
      {children}
    </Component>
  );
}

export function StaggerItem({ as: Component = "div", className = "", children, id }: { as?: Tag; className?: string; children: ReactNode; id?: string }) {
  return (
    <Component id={id} className={`stagger-item ${className}`}>
      {children}
    </Component>
  );
}
