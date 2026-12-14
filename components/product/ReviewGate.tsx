import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { hasPurchased } from "@/lib/purchases";
import { db } from "@/lib/db";
import { ReviewForm } from "./ReviewForm";

export async function ReviewGate({ productId, slug }: { productId: string; slug: string }) {
  const user = await getCurrentUser();
  if (!user)
    return (
      <p className="mt-6 text-sm text-muted">
        Sharh yozish uchun <Link href={`/login?next=/product/${slug}`} className="font-medium text-cobalt">hisobingizga kiring</Link>.
      </p>
    );
  if (!(await hasPurchased(user.id, productId))) return <p className="mt-6 text-sm text-muted">Sharhni mahsulotni sotib olganlar yozadi.</p>;
  const mine = await db.review.findUnique({ where: { productId_userId: { productId, userId: user.id } }, select: { rating: true, comment: true } });
  return <ReviewForm productId={productId} initial={mine} />;
}
