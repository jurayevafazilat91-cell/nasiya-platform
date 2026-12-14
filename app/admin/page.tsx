import Link from "next/link";
import { streamed } from "@/components/admin/streamed";
import Image from "next/image";
import { AlertTriangle, ArrowRight, ShoppingCart, TrendingUp, Users, Wallet } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dailyRevenue } from "@/lib/admin";
import { formatSum } from "@/lib/money";
import { STATUS, formatDate } from "@/lib/orders";
import { PageHead } from "@/components/admin/PageHead";
import { RevenueChart } from "@/components/admin/RevenueChart";
import { Stagger } from "@/components/Reveal";

async function loadDashboard() {
  const since = new Date(Date.now() - 30 * 86400_000);
  return Promise.all([
    db.order.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true, total: true, status: true } }),
    db.user.count({ where: { role: "USER", orders: { some: {} } } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { user: { select: { name: true } } } }),
    db.product.findMany({ where: { stock: { lte: 5 } }, orderBy: { stock: "asc" }, take: 6 }),
    db.product.findMany({ orderBy: { sold: "desc" }, take: 5 }),
  ]);
}

export default streamed(Dashboard);

async function Dashboard() {
  await requireAdmin();
  const [orders30, customers, recent, lowStock, top] = await loadDashboard();
  const live = orders30.filter((o) => o.status !== "CANCELLED");
  const revenue = live.reduce((s, o) => s + o.total, 0);
  const days = dailyRevenue(orders30, 14).map((d) => ({
    label: `${String(d.date.getDate()).padStart(2, "0")}.${String(d.date.getMonth() + 1).padStart(2, "0")}`,
    total: d.total,
    count: d.count,
  }));

  const kpis = [
    { icon: Wallet, label: "Tushum, 30 kun", value: formatSum(revenue) },
    { icon: ShoppingCart, label: "Buyurtmalar, 30 kun", value: String(live.length) },
    { icon: TrendingUp, label: "O'rtacha chek", value: formatSum(live.length ? revenue / live.length : 0) },
    { icon: Users, label: "Xaridorlar", value: String(customers) },
  ];

  return (
    <>
      <PageHead title="Boshqaruv" sub="So'nggi 30 kun ko'rsatkichlari" />
      <Stagger className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ icon: Icon, label, value }) => (
          <div key={label} className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm text-muted">{label}</p>
              <span className="grid size-9 place-items-center rounded-xl bg-cobalt-soft text-cobalt"><Icon className="size-4" /></span>
            </div>
            <p className="font-mono text-2xl font-semibold tabular">{value}</p>
          </div>
        ))}
      </Stagger>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section className="card p-6">
          <h2 className="mb-4 font-display font-semibold">Kunlik tushum, 14 kun</h2>
          <RevenueChart days={days} />
        </section>
        <section className="card p-6">
          <h2 className="mb-4 font-display font-semibold">Eng ko'p sotilgan</h2>
          <ol className="space-y-3">
            {top.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3">
                <span className="w-4 font-mono text-sm text-muted">{i + 1}</span>
                <div className="relative size-10 overflow-hidden rounded-xl bg-surface-2"><Image src={JSON.parse(p.images)[0]} alt="" fill sizes="40px" className="object-cover" /></div>
                <p className="min-w-0 flex-1 truncate text-sm">{p.name}</p>
                <span className="font-mono text-sm tabular">{p.sold}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display font-semibold">So'nggi buyurtmalar</h2>
            <Link href="/admin/orders" className="flex items-center gap-1 text-sm text-cobalt">Hammasi <ArrowRight className="size-4" /></Link>
          </div>
          <ul className="divide-y divide-line">
            {recent.map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-3 text-sm">
                <Link href={`/order/${o.id}`} className="font-mono font-semibold hover:text-cobalt">#{o.number}</Link>
                <span className="min-w-0 flex-1 truncate text-muted">{o.user.name} · {formatDate(o.createdAt)}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs ${STATUS[o.status].tone}`}>{STATUS[o.status].label}</span>
                <span className="font-mono tabular">{formatSum(o.total)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-6">
          <h2 className="mb-4 flex items-center gap-2 font-display font-semibold"><AlertTriangle className="size-4 text-saffron" /> Zaxira kam</h2>
          {lowStock.length === 0 ? <p className="text-sm text-muted">Hamma mahsulot yetarli.</p> : (
            <ul className="space-y-2">
              {lowStock.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/products/${p.id}`} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-surface-2">
                    <span className="truncate">{p.name}</span>
                    <span className={`font-mono font-semibold ${p.stock === 0 ? "text-anor" : "text-ink"}`}>{p.stock} ta</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
