"use client";

import { CalendarDays, List } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { SPRING } from "@/components/motion";
import { CardHeader } from "@/components/ui";
import { DUE_VIEW_COOKIE, type DueView } from "@/lib/dashboard";

const ICONS = { calendar: CalendarDays, list: List };

// "Who has to pay" as a calendar or as a list. The choice is kept in a cookie, so the server sends the
// right one from the first frame.
export function DueViews({ title, subtitle, initial, calendar, list, children }: { title: string; subtitle: string; initial: DueView; calendar: ReactNode; list: ReactNode; children?: ReactNode }) {
  const t = useTranslations("overview");
  const [view, setView] = useState(initial);
  useEffect(() => {
    document.cookie = `${DUE_VIEW_COOKIE}=${view}; path=/app; max-age=31536000; SameSite=Lax`;
  }, [view]);
  return (
    <>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          <div role="group" aria-label={t("views.label")} className="flex shrink-0 rounded-[10px] border border-line bg-[#17161b] p-0.5">
            {(["calendar", "list"] as const).map((v) => {
              const Icon = ICONS[v];
              return (
                <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)} className="press relative rounded-lg px-3 py-2 text-xs text-dim hover:text-white aria-pressed:text-white">
                  {v === view && <motion.span layoutId="due-view" transition={SPRING} className="card-inner absolute inset-0 rounded-lg!" />}
                  <span className="relative flex items-center gap-1.5">
                    <Icon aria-hidden className="size-4" />
                    <span className="max-sm:sr-only">{t(`views.${v}`)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        }
      />
      {children}
      {view === "calendar" ? calendar : list}
    </>
  );
}
