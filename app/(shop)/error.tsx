"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Lost } from "@/components/Lost";

export default function ShopError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <Lost code="Voy!" title="Sahifani yuklab bo'lmadi" text="Server javob bermadi. Qayta urinib ko'ring yoki birozdan so'ng qayting.">
      <button onClick={retry} className="btn bg-on-cobalt text-cobalt hover:opacity-90">Qayta urinish</button>
      <Link href="/" className="btn border border-on-cobalt/40 text-on-cobalt hover:bg-on-cobalt/10">Bosh sahifa</Link>
    </Lost>
  );
}
