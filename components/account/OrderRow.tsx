import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatSum } from "@/lib/money";
import { STATUS, formatDate } from "@/lib/orders";

export function OrderRow({ o }: { o: { id: string; number: number; status: string; total: number; createdAt: Date; _count: { items: number } } }) {
  const s = STATUS[o.status];
  return (
    <li>
      <Link href={`/order/${o.id}`} className="group flex items-center gap-4 py-4">
        <div className="min-w-0 flex-1">
          <p className="font-mono font-semibold">#{o.number}</p>
          <p className="text-sm text-muted">{formatDate(o.createdAt)} · {o._count.items} ta mahsulot</p>
        </div>
        <span className={`hidden rounded-full px-3 py-1 text-xs font-medium sm:inline ${s.tone}`}>{s.label}</span>
        <p className="font-mono font-semibold tabular">{formatSum(o.total)}</p>
        <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-1" />
      </Link>
    </li>
  );
}
