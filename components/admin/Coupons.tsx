"use client";
import { useEffect, useRef, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createCoupon, deleteCoupon, toggleCoupon } from "@/app/actions/admin";
import type { FormState } from "@/lib/validators";
import { cn } from "@/lib/cn";
import { useFormAction } from "../useFormAction";

export function CouponForm() {
  const [state, submit, pending] = useFormAction<FormState>(createCoupon, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      toast.success("Promokod yaratildi");
      form.current?.reset();
    }
  }, [state]);
  const err = (k: string) => state?.fields?.[k]?.[0];
  return (
    <form ref={form} onSubmit={submit} className="card h-fit space-y-4 p-6">
      <h2 className="font-display font-semibold">Yangi promokod</h2>
      <L label="Kod" error={err("code")}><input name="code" className="input font-mono uppercase" placeholder="YOZ25" required /></L>
      <div className="grid grid-cols-2 gap-3">
        <L label="Turi"><select name="type" className="input"><option value="PERCENT">Foiz</option><option value="FIXED">So'm</option></select></L>
        <L label="Qiymati" error={err("value")}><input name="value" type="number" min={1} className="input font-mono" required /></L>
      </div>
      <L label="Minimal summa" error={err("minSubtotal")}><input name="minSubtotal" type="number" min={0} className="input font-mono" placeholder="0" /></L>
      <div className="grid grid-cols-2 gap-3">
        <L label="Limit" error={err("usageLimit")}><input name="usageLimit" type="number" min={1} className="input font-mono" placeholder="∞" /></L>
        <L label="Tugash sanasi"><input name="expiresAt" type="date" className="input" /></L>
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />} Yaratish</button>
    </form>
  );
}

function L({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-anor">{error}</span>}
    </label>
  );
}

export function CouponActions({ id, active, code }: { id: string; active: boolean; code: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center justify-end gap-2">
      <button
        role="switch"
        aria-checked={active}
        aria-label={`${code} faol`}
        disabled={pending}
        onClick={() => start(() => toggleCoupon(id))}
        className={cn("relative h-6 w-10 rounded-full transition-colors", active ? "bg-feruza" : "bg-line")}
      >
        <span className={cn("absolute top-1 size-4 rounded-full bg-white shadow transition-transform duration-300 ease-[var(--ease-spring)]", active ? "translate-x-5" : "translate-x-1")} />
      </button>
      <button
        disabled={pending}
        aria-label={`${code}ni o'chirish`}
        className="rounded-lg p-2 text-muted hover:bg-anor/10 hover:text-anor"
        onClick={() => confirm(`${code} o'chirilsinmi?`) && start(() => deleteCoupon(id))}
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
