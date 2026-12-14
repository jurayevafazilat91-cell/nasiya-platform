"use client";
import Image from "next/image";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/cn";

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const go = (n: number) => setI((n + images.length) % images.length);

  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row lg:sticky lg:top-24 lg:self-start">
      {images.length > 1 && (
        <div className="flex gap-2 sm:flex-col" role="tablist" aria-label="Rasmlar">
          {images.map((src, n) => (
            <button
              key={src}
              role="tab"
              aria-selected={n === i}
              aria-label={`${n + 1}-rasm`}
              onClick={() => setI(n)}
              className={cn("relative size-16 overflow-hidden rounded-2xl border-2 transition-all sm:size-20", n === i ? "border-cobalt" : "border-transparent opacity-60 hover:opacity-100")}
            >
              <Image src={src} alt="" fill sizes="80px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
      <div
        id="product-main-image"
        className="relative aspect-square flex-1 cursor-zoom-in overflow-hidden rounded-[2rem] bg-surface-2"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
        }}
        onMouseLeave={() => setZoom(null)}
      >
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={i}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            drag={images.length > 1 ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={(_, info) => {
              if (info.offset.x < -60) go(i + 1);
              else if (info.offset.x > 60) go(i - 1);
            }}
          >
            <Image
              src={images[i]}
              alt={name}
              fill
              priority
              sizes="(min-width: 1024px) 55vw, 100vw"
              draggable={false}
              className="object-cover transition-transform duration-200 ease-out"
              style={zoom ? { transform: "scale(1.8)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
            />
          </motion.div>
        </AnimatePresence>
        {images.length > 1 && (
          <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5 sm:hidden">
            {images.map((_, n) => (
              <span key={n} className={cn("h-1.5 rounded-full bg-white transition-all", n === i ? "w-5" : "w-1.5 opacity-60")} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
