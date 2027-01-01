import { requireMember } from "@/server/auth/session";
import { photoAnswer } from "@/server/photo";
import { readReceiptPhoto } from "@/server/services/receipt";

// A receipt's photo in, its sum and day out.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const actor = await requireMember((await params).slug);
  return photoAnswer(request, (jpeg) => readReceiptPhoto(actor, jpeg));
}
