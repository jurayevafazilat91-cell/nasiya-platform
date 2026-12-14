import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { OrderRow } from "@/components/account/OrderRow";
import { ArrowRight, LogOut, MapPin, Package, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatSum } from "@/lib/money";
import { logout } from "@/app/actions/auth";
import { ProfileForm } from "@/components/account/ProfileForm";
import { DeleteAddressButton } from "@/components/account/DeleteAddressButton";
import { Stagger } from "@/components/Reveal";

export const metadata: Metadata = { title: "Kabinet" };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
      <Suspense fallback={<div className="space-y-6"><div className="skeleton h-24 rounded-3xl" /><div className="skeleton h-80 rounded-3xl" /></div>}>
        <Account />
      </Suspense>
    </div>
  );
}

async function Account() {
  const user = await requireUser("/account");
  const [orders, addresses, stats] = await Promise.all([
    db.order.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 4, include: { _count: { select: { items: true } } } }),
    db.address.findMany({ where: { userId: user.id } }),
    db.order.aggregate({ where: { userId: user.id, status: { not: "CANCELLED" } }, _sum: { total: true }, _count: true }),
  ]);

  return (
    <>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="grid size-16 place-items-center rounded-full bg-cobalt font-display text-2xl font-semibold text-on-cobalt">{user.name[0]}</span>
          <div>
            <p className="eyebrow">Kabinet</p>
            <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Salom, {user.name.split(" ")[0]}</h1>
          </div>
        </div>
        <form action={logout}>
          <button className="btn-outline"><LogOut className="size-4" /> Chiqish</button>
        </form>
      </div>

      <Stagger className="mb-10 grid gap-4 sm:grid-cols-3">
        {[
          { icon: Package, label: "Buyurtmalar", value: String(stats._count) },
          { icon: Wallet, label: "Jami xarid", value: formatSum(stats._sum.total ?? 0) },
          { icon: MapPin, label: "Manzillar", value: String(addresses.length) },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="card flex items-center gap-4 p-5">
            <span className="grid size-12 place-items-center rounded-2xl bg-cobalt-soft text-cobalt"><Icon className="size-5" /></span>
            <div>
              <p className="text-sm text-muted">{label}</p>
              <p className="font-mono text-xl font-semibold tabular">{value}</p>
            </div>
          </div>
        ))}
      </Stagger>

      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">So'nggi buyurtmalar</h2>
            <Link href="/account/orders" className="flex items-center gap-1 text-sm font-medium text-cobalt">Hammasi <ArrowRight className="size-4" /></Link>
          </div>
          {orders.length === 0 ? (
            <p className="py-10 text-center text-muted">Hali buyurtma yo'q. <Link href="/catalog" className="text-cobalt">Katalogga o'ting</Link></p>
          ) : (
            <ul className="divide-y divide-line">
              {orders.map((o) => <OrderRow key={o.id} o={o} />)}
            </ul>
          )}
        </section>

        <div className="space-y-8">
          <section className="card p-6">
            <h2 className="mb-4 font-display text-lg font-semibold">Profil</h2>
            <ProfileForm name={user.name} phone={user.phone ?? ""} email={user.email} />
          </section>
          <section className="card p-6">
            <h2 className="mb-4 font-display text-lg font-semibold">Manzillar</h2>
            {addresses.length === 0 ? (
              <p className="text-sm text-muted">Buyurtma berishda manzilni saqlashingiz mumkin.</p>
            ) : (
              <ul className="space-y-3">
                {addresses.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 rounded-2xl bg-surface-2 p-4 text-sm">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-cobalt" />
                    <div className="flex-1">
                      <p className="font-medium">{a.city}</p>
                      <p className="text-muted">{a.address}</p>
                      <p className="font-mono text-xs text-muted">{a.fullName} · {a.phone}</p>
                    </div>
                    <DeleteAddressButton id={a.id} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
