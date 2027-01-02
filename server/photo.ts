import { ServiceError } from "@/server/services/context";

export const MAX_BYTES = 2_000_000; // the page sends about 300 KB

export const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

// What `read` sees on the photo in a request, for routes that have already asked who is there. They are not server
// actions, for the reason of the assistant's route.
export async function photoAnswer(request: Request, read: (jpeg: Uint8Array) => Promise<object>) {
  const length = Number(request.headers.get("content-length"));
  if (!(length > 0 && length <= MAX_BYTES)) return Response.json({ error: "failed" }, { status: 413 });
  const jpeg = new Uint8Array(await request.arrayBuffer());
  if (jpeg.length > MAX_BYTES || !isJpeg(jpeg)) return Response.json({ error: "failed" }, { status: 415 });
  try {
    return Response.json(await read(jpeg));
  } catch (e) {
    if (e instanceof ServiceError) return Response.json({ error: "limit" }, { status: 429 });
    throw e;
  }
}
