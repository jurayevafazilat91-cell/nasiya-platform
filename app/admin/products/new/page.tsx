import { requireAdmin } from "@/lib/auth";
import { streamed } from "@/components/admin/streamed";
import { db } from "@/lib/db";
import { PageHead } from "@/components/admin/PageHead";
import { ProductEditor } from "@/components/admin/ProductEditor";

export default streamed(NewProduct);

async function NewProduct() {
  await requireAdmin();
  const categories = await db.category.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHead title="Yangi mahsulot" />
      <ProductEditor categories={categories} />
    </>
  );
}
