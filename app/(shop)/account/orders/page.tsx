import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { OrderRow } from "@/components/account/OrderRow";

export const metadata: Metadata = { title: "Buyurtmalarim" };

export default function OrdersPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6">
      <Link href="/account" className="text-sm text-muted hover:text-ink">← Kabinet</Link>
      <h1 className="mb-8 mt-2 font-display text-3xl font-semibold tracking-tight">Buyurtmalarim</h1>
      <Suspense fallback={<div className="skeleton h-96 rounded-3xl" />}>
        <Orders />
      </Suspense>
    </div>
  );
}

async function Orders() {
  const user = await requireUser("/account/orders");
  const orders = await db.order.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, include: { _count: { select: { items: true } } } });
  if (!orders.length) return <p className="card p-10 text-center text-muted">Hali buyurtma yo'q.</p>;
  return (
    <ul className="card divide-y divide-line px-6">
      {orders.map((o) => <OrderRow key={o.id} o={o} />)}
    </ul>
  );
}
