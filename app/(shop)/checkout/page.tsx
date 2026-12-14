import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";

export const metadata: Metadata = { title: "Rasmiylashtirish" };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <p className="eyebrow mb-2">Xarid</p>
      <h1 className="mb-8 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Rasmiylashtirish</h1>
      <Suspense fallback={<div className="grid gap-8 lg:grid-cols-[1fr_380px]"><div className="skeleton h-[480px] rounded-3xl" /><div className="skeleton h-80 rounded-3xl" /></div>}>
        <Checkout />
      </Suspense>
    </div>
  );
}

async function Checkout() {
  const user = await requireUser("/checkout");
  const addresses = await db.address.findMany({ where: { userId: user.id }, select: { id: true, fullName: true, phone: true, city: true, address: true } });
  return <CheckoutForm user={{ name: user.name, phone: user.phone ?? "" }} addresses={addresses} />;
}
