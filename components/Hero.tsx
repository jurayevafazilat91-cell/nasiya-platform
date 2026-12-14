"use client";
import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { Ikat } from "./Ikat";
import { formatSum } from "@/lib/money";

type HeroProduct = { slug: string; name: string; image: string; price: number };

const words = ["Hamma", "narsa", "—", "bir", "bozorda."];

export function Hero({ products }: { products: HeroProduct[] }) {
  const reduce = useReducedMotion();
  const spots = [
    "left-[4%] top-[8%] w-[38%] lg:w-[46%] rotate-[-6deg]",
    "right-[4%] top-[16%] w-[34%] lg:top-[22%] lg:w-[40%] rotate-[5deg]",
    "left-[30%] bottom-[5%] w-[32%] lg:left-[22%] lg:w-[38%] rotate-[3deg]",
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
      <div className="relative grid overflow-hidden rounded-[2rem] bg-cobalt text-white lg:grid-cols-[1.1fr_1fr] dark:bg-[#1a2a8f]">
        <div className="relative z-10 flex flex-col justify-center gap-6 px-6 py-14 sm:px-12 lg:py-24">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-white/85">Qishki yarmarka · 31-dekabrgacha</p>
          <h1 className="font-display text-[clamp(2.4rem,6vw,4.6rem)] font-semibold leading-[0.98] tracking-tight">
            {words.map((w, i) => (
              // real spaces between the animated words, so the heading reads as a sentence
              <Fragment key={i}>
              {i > 0 && " "}
              <motion.span
                className="inline-block"
                initial={reduce ? false : { opacity: 0, y: "0.6em", rotate: 4 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ delay: 0.1 + i * 0.08, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              >
                {w}
              </motion.span>
              </Fragment>
            ))}
          </h1>
          <motion.p
            className="max-w-md text-lg text-white/80"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
          >
            Smartfondan sopol krujkagacha 45 ta tanlangan mahsulot. 500 000 so'mdan yuqori xaridlarga yetkazish bepul.
          </motion.p>
          <motion.div
            className="flex flex-wrap gap-3"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
          >
            <Link href="/catalog" className="btn h-12 bg-white px-6 text-[#12162b] hover:bg-saffron">
              Xaridni boshlash <ArrowRight className="size-4" />
            </Link>
            <Link href="/catalog?sale=1" className="btn h-12 border border-white/30 px-6 text-white hover:bg-white/10">
              Chegirmalar
            </Link>
          </motion.div>
        </div>

        <div className="relative min-h-[440px] lg:min-h-0">
          <Ikat className="absolute inset-0 opacity-90 [mask-image:linear-gradient(to_right,transparent,black_30%)] max-lg:[mask-image:linear-gradient(to_bottom,transparent,black_30%)]" />
          {products.slice(0, 3).map((p, i) => (
            <motion.div
              key={p.slug}
              className={`absolute ${spots[i]}`}
              initial={reduce ? false : { opacity: 0, y: 40, scale: 0.9 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, y: [0, -10, 0], scale: 1 }}
              transition={{
                opacity: { delay: 0.3 + i * 0.15, duration: 0.6 },
                scale: { delay: 0.3 + i * 0.15, duration: 0.6 },
                y: { delay: 1 + i * 0.4, duration: 5 + i, repeat: Infinity, ease: "easeInOut" },
              }}
            >
              <Link href={`/product/${p.slug}`} className="block rounded-3xl bg-white p-2 text-[#12162b] shadow-2xl transition-transform duration-300 hover:-translate-y-1 hover:rotate-0">
                <div className="relative aspect-square overflow-hidden rounded-2xl">
                  <Image src={p.image} alt={p.name} fill priority sizes="(min-width: 1024px) 20vw, 40vw" className="object-cover" />
                </div>
                <div className="flex items-center justify-between gap-2 px-2 py-2">
                  <span className="line-clamp-1 text-xs font-medium">{p.name}</span>
                  <span className="shrink-0 font-mono text-xs font-semibold">{formatSum(p.price)}</span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
