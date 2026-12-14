"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { saveProduct } from "@/app/actions/admin";
import type { FormState } from "@/lib/validators";
import { cn } from "@/lib/cn";
import { useFormAction } from "../useFormAction";

export type EditorProduct = {
  id?: string; name: string; brand: string; categoryId: string; description: string; price: number; oldPrice: number | null;
  stock: number; images: string[]; colors: string[]; sizes: string[]; specs: Record<string, string>; featured: boolean;
};

export function ProductEditor({ product, categories }: { product?: EditorProduct; categories: { id: string; name: string }[] }) {
  const [state, submit, pending] = useFormAction<FormState>(saveProduct, undefined);
  const [images, setImages] = useState(product?.images.join("\n") ?? "");
  const err = (k: string) => state?.fields?.[k]?.[0];
  const preview = images.split("\n").map((s) => s.trim()).filter((s) => s.startsWith("https://images.unsplash.com/"));

  return (
    <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[1fr_340px]">
      {product?.id && <input type="hidden" name="id" value={product.id} />}
      <div className="card space-y-5 p-6">
        <F label="Nomi" error={err("name")}><input name="name" defaultValue={product?.name} className="input" required /></F>
        <div className="grid gap-5 sm:grid-cols-2">
          <F label="Brend" error={err("brand")}><input name="brand" defaultValue={product?.brand} className="input" required /></F>
          <F label="Kategoriya" error={err("categoryId")}>
            <select name="categoryId" defaultValue={product?.categoryId ?? ""} className="input" required>
              <option value="" disabled>Tanlang</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </F>
        </div>
        <F label="Tavsif" error={err("description")}><textarea name="description" defaultValue={product?.description} className="input h-28 py-3" required /></F>
        <div className="grid gap-5 sm:grid-cols-3">
          <F label="Narx, so'm" error={err("price")}><input name="price" type="number" min={1} defaultValue={product?.price} className="input font-mono" required /></F>
          <F label="Eski narx" error={err("oldPrice")} hint="Chegirma uchun"><input name="oldPrice" type="number" min={0} defaultValue={product?.oldPrice ?? ""} className="input font-mono" /></F>
          <F label="Zaxira" error={err("stock")}><input name="stock" type="number" min={0} defaultValue={product?.stock ?? 0} className="input font-mono" required /></F>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <F label="Ranglar" hint="Vergul bilan: Qora, Oq"><input name="colors" defaultValue={product?.colors.join(", ")} className="input" /></F>
          <F label="O'lchamlar" hint="Vergul bilan: S, M, L"><input name="sizes" defaultValue={product?.sizes.join(", ")} className="input" /></F>
        </div>
        <F label="Xususiyatlar" hint="Har qatorda — Nomi: qiymati">
          <textarea name="specs" defaultValue={Object.entries(product?.specs ?? {}).map(([k, v]) => `${k}: ${v}`).join("\n")} className="input h-28 py-3 font-mono text-xs" />
        </F>
      </div>

      <div className="space-y-6">
        <div className="card space-y-4 p-6">
          <F label="Rasmlar" error={err("images")} hint="Har qatorda bitta https://images.unsplash.com/… URL">
            <textarea name="images" value={images} onChange={(e) => setImages(e.target.value)} className="input h-28 py-3 font-mono text-xs" required />
          </F>
          {preview.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {preview.slice(0, 6).map((src) => (
                <div key={src} className="relative aspect-square overflow-hidden rounded-xl bg-surface-2"><Image src={src} alt="" fill sizes="100px" className="object-cover" /></div>
              ))}
            </div>
          )}
        </div>
        <label className="card flex items-center justify-between p-5 text-sm font-medium">
          Bosh sahifada ko'rsatish
          <input type="checkbox" name="featured" defaultChecked={product?.featured} className="size-5 accent-[var(--cobalt)]" />
        </label>
        {state?.error && <p role="alert" className="rounded-2xl bg-anor/10 p-4 text-sm text-anor">{state.error}</p>}
        <div className="flex gap-3">
          <Link href="/admin/products" className="btn-ghost">Bekor qilish</Link>
          <button className="btn-primary flex-1" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />} Saqlash</button>
        </div>
      </div>
    </form>
  );
}

function F({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className={cn("block", error && "[&_.input]:border-anor")}>{children}</span>
      {error ? <span className="mt-1.5 block text-sm text-anor">{error}</span> : hint ? <span className="mt-1.5 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}
