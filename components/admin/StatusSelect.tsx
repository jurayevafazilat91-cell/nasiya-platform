"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { updateOrderStatus } from "@/app/actions/admin";
import { canTransition } from "@/lib/admin";
import { STATUS, STATUSES } from "@/lib/orders";
import { cn } from "@/lib/cn";

export function StatusSelect({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const options = STATUSES.filter((s) => s === status || canTransition(status, s));
  return (
    <select
      value={status}
      disabled={pending || options.length === 1}
      aria-label="Buyurtma holati"
      onChange={(e) => {
        const next = e.target.value;
        if (next === "CANCELLED" && !confirm("Buyurtma bekor qilinsinmi? Mahsulotlar omborga qaytariladi.")) return;
        start(async () => {
          const r = await updateOrderStatus(id, next);
          if (r.error) toast.error(r.error);
          else toast.success(`Holat: ${STATUS[next].label}`);
        });
      }}
      className={cn("h-9 cursor-pointer rounded-full border-0 px-3 text-xs font-medium disabled:cursor-default", STATUS[status].tone, pending && "opacity-50")}
    >
      {options.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
    </select>
  );
}
