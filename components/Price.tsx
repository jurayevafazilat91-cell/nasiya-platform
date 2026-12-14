import { formatSum, discountPercent } from "@/lib/money";
import { cn } from "@/lib/cn";

export function Price({ price, oldPrice, size = "md" }: { price: number; oldPrice?: number | null; size?: "md" | "lg" }) {
  const off = discountPercent(price, oldPrice);
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={cn("whitespace-nowrap font-mono tabular font-semibold tracking-tight", size === "lg" ? "text-3xl" : "text-base", off > 0 && "text-anor")}>
        {formatSum(price)}
      </span>
      {off > 0 && <span className="whitespace-nowrap font-mono tabular text-sm text-muted line-through">{formatSum(oldPrice!)}</span>}
    </div>
  );
}
