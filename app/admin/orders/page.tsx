import Link from "next/link";
import { streamed } from "@/components/admin/streamed";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatSum } from "@/lib/money";
import { STATUS, STATUSES, formatDate } from "@/lib/orders";
import { PageHead } from "@/components/admin/PageHead";
import { StatusSelect } from "@/components/admin/StatusSelect";
import { cn } from "@/lib/cn";

export default streamed(AdminOrders);

async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdmin();
  const sp = await searchParams;
  const status = typeof sp.status === "string" && STATUSES.includes(sp.status) ? sp.status : undefined;
  const [orders, counts] = await Promise.all([
    db.order.findMany({ where: { status }, orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true, email: true } }, _count: { select: { items: true } } } }),
    db.order.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;

  return (
    <>
      <PageHead title="Buyurtmalar" sub="Holatni o'zgartiring: to'langan → yo'lda → yetkazildi" />
      <div className="mb-4 flex flex-wrap gap-2">
        {[undefined, ...STATUSES].map((s) => (
          <Link
            key={s ?? "all"}
            href={s ? `/admin/orders?status=${s}` : "/admin/orders"}
            className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", s === status ? "border-cobalt bg-cobalt-soft text-cobalt" : "border-line hover:border-ink")}
          >
            {s ? STATUS[s].label : "Hammasi"} <span className="font-mono text-xs text-muted">{s ? count(s) : counts.reduce((n, c) => n + c._count, 0)}</span>
          </Link>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <tr><th className="p-4">Raqam</th><th className="p-4">Mijoz</th><th className="p-4">Sana</th><th className="p-4">To'lov</th><th className="p-4 text-right">Summa</th><th className="p-4">Holat</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-surface-2/50">
                <td className="p-4"><Link href={`/order/${o.id}`} className="font-mono font-semibold hover:text-cobalt">#{o.number}</Link><span className="block text-xs text-muted">{o._count.items} ta mahsulot</span></td>
                <td className="p-4"><span className="block">{o.fullName}</span><span className="text-xs text-muted">{o.user.email}</span></td>
                <td className="p-4 font-mono text-xs text-muted">{formatDate(o.createdAt)}</td>
                <td className="p-4 text-muted">{o.payment === "card" ? "Karta" : "Naqd"} · {o.delivery === "express" ? "tezkor" : "standart"}</td>
                <td className="p-4 text-right font-mono tabular">{formatSum(o.total)}</td>
                <td className="p-4"><StatusSelect id={o.id} status={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {orders.length === 0 && <p className="p-10 text-center text-muted">Bu holatda buyurtma yo'q.</p>}
      </div>
    </>
  );
}
