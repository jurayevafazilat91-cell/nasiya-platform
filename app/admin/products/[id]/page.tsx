import Link from "next/link";
import { streamed } from "@/components/admin/streamed";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDTO } from "@/lib/products";
import { PageHead } from "@/components/admin/PageHead";
import { ProductEditor } from "@/components/admin/ProductEditor";

export default streamed(EditProduct);

async function EditProduct({ params }: PageProps<"/admin/products/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const [row, categories] = await Promise.all([
    db.product.findUnique({ where: { id } }),
    db.category.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  if (!row) notFound();
  const p = toDTO(row);
  return (
    <>
      <PageHead title={p.name} sub="Tahrirlash" action={<Link href={`/product/${p.slug}`} className="btn-outline"><ExternalLink className="size-4" /> Saytda ko'rish</Link>} />
      <ProductEditor categories={categories} product={p} />
    </>
  );
}
