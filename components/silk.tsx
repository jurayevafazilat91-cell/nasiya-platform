"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import picture from "./silk.webp";

// The cloth behind the sign-in pages. The still picture comes with the page, dim as before the first
// light; the moving one (silk-scene.ts) is loaded after it and hung over it. Reduced motion, no
// JavaScript or a failed download: the still picture stays, fully lit.
export function Silk() {
  const host = useRef<HTMLDivElement>(null);
  const cloth = useRef<Awaited<ReturnType<typeof import("./silk-scene").hang>>>(undefined);
  const path = usePathname();
  const shown = useRef(path);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false;
    import("./silk-scene")
      .then(({ hang }) => hang(host.current!, picture))
      .then((hung) => {
        if (gone) hung.stop();
        else cloth.current = hung;
      })
      .catch(() => host.current?.setAttribute("data-still", ""));
    return () => {
      gone = true;
      cloth.current?.stop();
      cloth.current = undefined;
    };
  }, []);

  // The layout stays between sign-in and sign-up, so the change of page can pass through the cloth.
  useEffect(() => {
    if (shown.current === path) return;
    shown.current = path;
    cloth.current?.gust(path === "/sign-up" ? 1 : -1);
  }, [path]);

  return (
    <div ref={host} aria-hidden className="fixed inset-x-0 top-0 -z-10 h-lvh overflow-hidden bg-night">
      <div className="absolute inset-0 scale-113 bg-cover bg-[position:71%_50%] opacity-30 landscape:bg-center still:opacity-75" style={{ backgroundImage: `url(${picture.src})` }} />
      <div className="absolute inset-x-0 top-0 z-10 h-28 bg-linear-to-b from-night/75 to-transparent" />
    </div>
  );
}
