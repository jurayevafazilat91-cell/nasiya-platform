import { requireMember } from "@/server/auth/session";
import { photoAnswer } from "@/server/photo";
import { readGoodsPhoto } from "@/server/services/goods";

// A supplier's document in, its goods out.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const actor = await requireMember((await params).slug);
  return photoAnswer(request, (jpeg) => readGoodsPhoto(actor, jpeg));
}
