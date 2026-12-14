import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatSum } from "@/lib/money";
import { STATUS, formatDate } from "@/lib/orders";
import { Totals } from "@/components/CartView";
import { OrderTimeline } from "@/components/order/OrderTimeline";
import { Celebrate } from "@/components/order/Celebrate";

export const metadata: Metadata = { title: "Buyurtma" };

export default function OrderPage(props: PageProps<"/order/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6">
      <Suspense fallback={<div className="skeleton h-96 rounded-3xl" />}>
        <Order {...props} />
      </Suspense>
    </div>
  );
}

async function Order({ params, searchParams }: PageProps<"/order/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/order/${id}`);
  const order = await db.order.findUnique({ where: { id }, include: { items: { include: { product: { select: { slug: true } } } } } });
  // Same 404 for "missing" and "not yours", so order ids can't be probed.
  if (!order || (order.userId !== user.id && user.role !== "ADMIN")) notFound();
  const isNew = (await searchParams).new === "1";
  const s = STATUS[order.status];

  return (
    <>
      {isNew && <Celebrate />}
      <div className="mb-8 text-center">
        {isNew && <p className="eyebrow mb-3">Rahmat!</p>}
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {isNew ? "Buyurtmangiz qabul qilindi" : `Buyurtma #${order.number}`}
        </h1>
        <p className="mt-3 text-muted">
          {isNew ? <>Buyurtma raqami <b className="font-mono text-ink">#{order.number}</b>. Kuryer yetkazishdan oldin qo'ng'iroq qiladi.</> : formatDate(order.createdAt)}
        </p>
      </div>

      <div className="card p-6 sm:p-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <span className={`rounded-full px-3 py-1 text-sm font-medium ${s.tone}`}>{s.label}</span>
          <span className="font-mono text-sm text-muted">{formatDate(order.createdAt)}</span>
        </div>
        <OrderTimeline status={order.status} />

        <ul className="mt-10 divide-y divide-line">
          {order.items.map((it) => (
            <li key={it.id} className="flex items-center gap-4 py-4">
              <Link href={`/product/${it.product.slug}`} className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-surface-2">
                <Image src={it.image} alt={it.name} fill sizes="64px" className="object-cover" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/product/${it.product.slug}`} className="font-medium hover:text-cobalt">{it.name}</Link>
                <p className="text-sm text-muted">{[it.color, it.size].filter(Boolean).join(" · ")} {it.quantity} × <span className="font-mono">{formatSum(it.price)}</span></p>
              </div>
              <p className="font-mono font-semibold tabular">{formatSum(it.price * it.quantity)}</p>
            </li>
          ))}
        </ul>

        <div className="mt-6 grid gap-8 border-t border-line pt-6 sm:grid-cols-2">
          <div className="space-y-1 text-sm">
            <p className="eyebrow mb-2">Yetkazish</p>
            <p className="font-medium">{order.fullName}</p>
            <p className="font-mono">{order.phone}</p>
            <p>{order.city}, {order.address}</p>
            {order.note && <p className="text-muted">Izoh: {order.note}</p>}
            <p className="pt-2 text-muted">{order.delivery === "express" ? "Tezkor yetkazish" : "Standart yetkazish"} · {order.payment === "card" ? "Karta" : "Qabul qilganda to'lov"}</p>
          </div>
          <Totals totals={order} code={order.couponCode} />
        </div>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/account/orders" className="btn-outline">Buyurtmalarim</Link>
        <Link href="/catalog" className="btn-primary">Xaridni davom ettirish</Link>
      </div>
    </>
  );
}
