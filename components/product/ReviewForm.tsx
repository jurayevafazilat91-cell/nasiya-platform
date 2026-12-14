"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { submitReview } from "@/app/actions/account";
import type { FormState } from "@/lib/validators";
import { cn } from "@/lib/cn";
import { useFormAction } from "../useFormAction";

const LABELS = ["", "Yomon", "O'rtacha emas", "Yaxshi", "Juda yaxshi", "A'lo"];

export function ReviewForm({ productId, initial }: { productId: string; initial: { rating: number; comment: string } | null }) {
  const [state, submit, pending] = useFormAction<FormState>(submitReview, undefined);
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [hover, setHover] = useState(0);
  useEffect(() => {
    if (state?.ok) toast.success("Sharhingiz uchun rahmat!");
  }, [state]);
  const shown = hover || rating;

  return (
    <form onSubmit={submit} className="mt-8 space-y-3 rounded-3xl bg-surface-2 p-5">
      <p className="font-medium">{initial ? "Sharhingizni tahrirlash" : "Sharh yozish"}</p>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Baho" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} yulduz`}
            whileHover={{ scale: 1.2 }}
            whileTap={{ scale: 0.85 }}
            onMouseEnter={() => setHover(n)}
            onClick={() => setRating(n)}
          >
            <Star className={cn("size-7 transition-colors", n <= shown ? "fill-saffron text-saffron" : "text-line")} />
          </motion.button>
        ))}
        <span className="ml-2 text-sm text-muted">{LABELS[shown]}</span>
      </div>
      {state?.fields?.rating && <p className="text-sm text-anor">{state.fields.rating[0]}</p>}
      <textarea name="comment" defaultValue={initial?.comment} className="input h-24 py-3" placeholder="Mahsulot haqida fikringiz" maxLength={1000} aria-label="Sharh matni" />
      {state?.fields?.comment && <p className="text-sm text-anor">{state.fields.comment[0]}</p>}
      {state?.error && <p role="alert" className="text-sm text-anor">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />} Yuborish</button>
    </form>
  );
}
