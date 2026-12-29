import { requireMember } from "@/server/auth/session";
import { ServiceError } from "@/server/services/context";
import { readReceiptPhoto } from "@/server/services/receipt";

const MAX_BYTES = 2_000_000; // the page sends about 300 KB

// A receipt's photo in, its sum and day out. Not a server action, for the reason of the assistant's route.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const actor = await requireMember((await params).slug);
  const length = Number(request.headers.get("content-length"));
  if (!(length > 0 && length <= MAX_BYTES)) return Response.json({ error: "failed" }, { status: 413 });
  const jpeg = new Uint8Array(await request.arrayBuffer());
  if (jpeg.length > MAX_BYTES || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff) return Response.json({ error: "failed" }, { status: 415 });
  try {
    return Response.json(await readReceiptPhoto(actor, jpeg));
  } catch (e) {
    if (e instanceof ServiceError) return Response.json({ error: "limit" }, { status: 429 });
    throw e;
  }
}
