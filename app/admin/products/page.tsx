import Image from "next/image";
import { streamed } from "@/components/admin/streamed";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatSum } from "@/lib/money";
import { PageHead } from "@/components/admin/PageHead";
import { DeleteProductButton } from "@/components/admin/DeleteProductButton";
import { SavedToast } from "@/components/admin/SavedToast";

export default streamed(AdminProducts);

async function AdminProducts({ searchParams }: PageProps<"/admin/products">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const products = await db.product.findMany({
    where: q ? { OR: [{ name: { contains: q } }, { brand: { contains: q } }] } : undefined,
    include: { category: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      {sp.saved && <SavedToast message="Mahsulot saqlandi" />}
      <PageHead title="Mahsulotlar" sub={`${products.length} ta mahsulot`} action={<Link href="/admin/products/new" className="btn-primary"><Plus className="size-4" /> Yangi mahsulot</Link>} />
      <form className="relative mb-4 max-w-sm">
        <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input name="q" defaultValue={q} placeholder="Nomi yoki brend…" className="input pl-10" aria-label="Mahsulot qidirish" />
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <tr><th className="p-4">Mahsulot</th><th className="p-4">Kategoriya</th><th className="p-4 text-right">Narx</th><th className="p-4 text-right">Zaxira</th><th className="p-4 text-right">Sotilgan</th><th className="p-4" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {products.map((p) => (
              <tr key={p.id} className="transition-colors hover:bg-surface-2/50">
                <td className="p-4">
                  <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3 hover:text-cobalt">
                    <span className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-surface-2"><Image src={JSON.parse(p.images)[0]} alt="" fill sizes="44px" className="object-cover" /></span>
                    <span><span className="block font-medium">{p.name}</span><span className="text-xs text-muted">{p.brand}{p.featured && " · ★ tanlangan"}</span></span>
                  </Link>
                </td>
                <td className="p-4 text-muted">{p.category.name}</td>
                <td className="p-4 text-right font-mono tabular">{formatSum(p.price)}</td>
                <td className={`p-4 text-right font-mono tabular ${p.stock === 0 ? "text-anor" : p.stock <= 5 ? "text-saffron" : ""}`}>{p.stock}</td>
                <td className="p-4 text-right font-mono tabular text-muted">{p.sold}</td>
                <td className="p-4 text-right"><DeleteProductButton id={p.id} name={p.name} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
