"use client";

import { MotionConfig } from "motion/react";
import { type CSSProperties, type ReactNode, useEffect } from "react";

// Shared motion primitives. MotionConfig turns transforms off for users who ask the OS for
// reduced motion; opacity still fades.

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
// Sliding highlights of switches and chips: used all day, so quick and without bounce.
export const SPRING = { type: "spring", bounce: 0, duration: 0.25 } as const;

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

// Entrances run in CSS (globals.css `.reveal`, `.stagger`) so server-rendered content shows
// without waiting for hydration. Inside a store (`.store`) they are switched off, except on the
// dashboard's first opening (components/first-visit.tsx).

export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <div className={`reveal ${className}`} style={delay ? { animationDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}

// Plays each `data-reveal` element once, when it is scrolled to. Only elements still below the
// fold are hidden, after hydration, so nothing on screen blinks or waits for JavaScript.
export function RevealOnScroll() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.reveal = "shown";
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    for (const el of document.querySelectorAll<HTMLElement>("[data-reveal]")) {
      if (el.getBoundingClientRect().top < window.innerHeight) continue;
      el.dataset.reveal = "hidden";
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);
  return null;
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
