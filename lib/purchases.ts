import "server-only";
import { db } from "./db";

/** Only buyers with a non-cancelled order can review a product. */
export async function hasPurchased(userId: string, productId: string) {
  const n = await db.orderItem.count({ where: { productId, order: { userId, status: { not: "CANCELLED" } } } });
  return n > 0;
}
