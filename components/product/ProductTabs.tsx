"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Stars } from "../Stars";
import { cn } from "@/lib/cn";

type Review = { id: string; rating: number; comment: string; name: string; date: string };

export function ProductTabs({ description, specs, rating, reviews, reviewForm }: {
  description: string; specs: Record<string, string>; rating: number; reviews: Review[]; reviewForm?: React.ReactNode;
}) {
  const tabs = [
    { id: "desc", label: "Tavsif" },
    { id: "specs", label: "Xususiyatlar" },
    { id: "reviews", label: `Sharhlar (${reviews.length})` },
  ];
  const [tab, setTab] = useState("desc");

  return (
    <section id="reviews" className="mt-16 scroll-mt-24">
      <div className="flex gap-1 border-b border-line" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn("relative px-4 py-3 text-sm font-medium transition-colors", tab === t.id ? "text-ink" : "text-muted hover:text-ink")}
          >
            {t.label}
            {tab === t.id && <motion.span layoutId="tab-line" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-cobalt" />}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          role="tabpanel"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
          className="py-8"
        >
          {tab === "desc" && <p className="max-w-3xl text-lg leading-relaxed">{description}</p>}
          {tab === "specs" &&
            (Object.keys(specs).length ? (
              <dl className="grid max-w-3xl sm:grid-cols-2">
                {Object.entries(specs).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-dashed border-line py-3 text-sm">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-muted">Xususiyatlar ko'rsatilmagan.</p>
            ))}
          {tab === "reviews" && <Reviews rating={rating} reviews={reviews} form={reviewForm} />}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

function Reviews({ rating, reviews, form }: { rating: number; reviews: Review[]; form?: React.ReactNode }) {
  const dist = [5, 4, 3, 2, 1].map((s) => reviews.filter((r) => r.rating === s).length);
  return (
    <div className="grid gap-10 lg:grid-cols-[280px_1fr]">
      <div>
        <p className="font-display text-5xl font-semibold tabular">{reviews.length ? rating.toFixed(1) : "—"}</p>
        <Stars value={rating} className="mt-2" />
        <ul className="mt-5 space-y-1.5">
          {dist.map((n, i) => (
            <li key={i} className="flex items-center gap-2 text-xs">
              <span className="w-3 font-mono">{5 - i}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                <motion.div
                  className="h-full origin-left rounded-full bg-saffron"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: reviews.length ? n / reviews.length : 0 }}
                  transition={{ delay: 0.1 + i * 0.05, duration: 0.6 }}
                />
              </div>
              <span className="w-4 font-mono text-muted">{n}</span>
            </li>
          ))}
        </ul>
        {form}
      </div>
      <ul className="space-y-4">
        {reviews.length === 0 && <li className="text-muted">Birinchi bo'lib sharh qoldiring — mahsulotni sotib olgandan keyin.</li>}
        {reviews.map((r) => (
          <li key={r.id} className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-full bg-cobalt-soft font-display text-sm font-semibold text-cobalt">{r.name[0]}</span>
                <div>
                  <p className="text-sm font-semibold">{r.name}</p>
                  <Stars value={r.rating} />
                </div>
              </div>
              <time className="font-mono text-xs text-muted" dateTime={r.date}>{r.date.slice(0, 10).split("-").reverse().join(".")}</time>
            </div>
            <p className="mt-3 text-sm leading-relaxed">{r.comment}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
