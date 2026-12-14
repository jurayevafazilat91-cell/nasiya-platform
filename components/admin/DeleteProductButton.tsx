"use client";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteProduct } from "@/app/actions/admin";

export function DeleteProductButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      aria-label={`${name}ni o'chirish`}
      className="rounded-lg p-2 text-muted hover:bg-anor/10 hover:text-anor disabled:opacity-40"
      onClick={() => {
        if (!confirm(`"${name}" o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.`)) return;
        start(async () => {
          const r = await deleteProduct(id);
          if (r.error) toast.error(r.error);
          else toast.success("Mahsulot o'chirildi");
        });
      }}
    >
      <Trash2 className="size-4" />
    </button>
  );
}
