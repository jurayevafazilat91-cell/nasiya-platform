const MAX_SIDE = 1600;

// Drawn again: smaller, always a JPEG, and without the place and time a phone writes into its photos.
async function asJpeg(file: File) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const paper = canvas.getContext("2d")!;
  paper.fillStyle = "#fff"; // a transparent screenshot would turn black
  paper.fillRect(0, 0, canvas.width, canvas.height);
  paper.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no picture"))), "image/jpeg", 0.85));
}

// A photo from this device to a route of server/photo.ts, and what was read off it.
export async function sendPhoto<T>(url: string, file: File): Promise<T | { error: "off" | "failed" | "limit" }> {
  try {
    const response = await fetch(url, { method: "POST", headers: { "content-type": "image/jpeg" }, body: await asJpeg(file) });
    return (await response.json()) as T;
  } catch {
    return { error: "failed" };
  }
}
