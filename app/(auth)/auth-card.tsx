"use client";

import { type ReactNode, useEffect, useRef } from "react";

// A pane of dark glass over the cloth. Another page, an error or a hint changes the height of its
// content, and the pane follows smoothly instead of jumping.
export function AuthCard({ children }: { children: ReactNode }) {
  const pane = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const [outer, inner] = [pane.current!, content.current!];
    const watch = new ResizeObserver(() => {
      outer.style.height = `${inner.offsetHeight}px`;
    });
    watch.observe(inner);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={pane} className="auth-card w-full max-w-[430px]">
      <div ref={content} className="px-5 py-7 sm:px-7">
        {children}
      </div>
    </div>
  );
}
