import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

export function Stars({ value, count, className }: { value: number; count?: number; className?: string }) {
  return (
    <div className={cn("flex items-center gap-1 text-sm", className)} aria-label={`Reyting ${value.toFixed(1)} / 5`}>
      <div className="flex">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={cn("size-3.5", i <= Math.round(value) ? "fill-saffron text-saffron" : "text-line fill-line")} />
        ))}
      </div>
      {count !== undefined && <span className="text-muted tabular">({count})</span>}
    </div>
  );
}
