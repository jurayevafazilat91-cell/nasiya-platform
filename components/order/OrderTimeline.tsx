"use client";
import { motion } from "motion/react";
import { Check, PackageCheck, Truck, ClipboardCheck, X } from "lucide-react";
import { timelineStep } from "@/lib/orders";
import { cn } from "@/lib/cn";

const steps = [
  { label: "Qabul qilindi", icon: ClipboardCheck },
  { label: "Yo'lda", icon: Truck },
  { label: "Yetkazildi", icon: PackageCheck },
];

export function OrderTimeline({ status }: { status: string }) {
  const at = timelineStep(status);
  if (at < 0)
    return <p className="flex items-center gap-2 rounded-2xl bg-anor/10 p-4 text-sm text-anor"><X className="size-4" /> Buyurtma bekor qilingan</p>;
  return (
    <ol className="relative grid grid-cols-3">
      <div className="absolute left-[16.6%] right-[16.6%] top-5 h-0.5 bg-line" />
      <motion.div
        className="absolute left-[16.6%] top-5 h-0.5 origin-left bg-feruza"
        style={{ width: "66.8%" }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: at / 2 }}
        transition={{ duration: 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
      />
      {steps.map(({ label, icon: Icon }, i) => (
        <li key={label} className="relative flex flex-col items-center gap-2 text-center">
          <motion.span
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.2 + i * 0.25, type: "spring", stiffness: 400, damping: 18 }}
            className={cn("grid size-10 place-items-center rounded-full border-2", i <= at ? "border-feruza bg-feruza text-white" : "border-line bg-surface text-muted")}
          >
            {i < at ? <Check className="size-4" /> : <Icon className="size-4" />}
          </motion.span>
          <span className={cn("text-xs font-medium sm:text-sm", i <= at ? "text-ink" : "text-muted")}>{label}</span>
        </li>
      ))}
    </ol>
  );
}
