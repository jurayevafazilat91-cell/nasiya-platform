"use client";

import { Camera, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { businessDate, formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import type { Receipt } from "@/lib/receipt";

type Answer = Receipt | { error: "off" | "failed" | "limit" };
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

// Fills the sum of the payment form around it from a photo of the receipt. The seller still checks and submits.
export function ReceiptPhoto({ slug }: { slug: string }) {
  const t = useTranslations("receipt");
  const file = useRef<HTMLInputElement>(null);
  const [answer, setAnswer] = useState<Answer>();
  const [busy, setBusy] = useState(false);

  const read = async (picked: File) => {
    setBusy(true);
    setAnswer(undefined);
    // Emptied first: the sum of another receipt, or the suggested one, must not be sent as if this receipt said it.
    const amount = file.current?.form?.elements.namedItem("amount");
    if (amount instanceof HTMLInputElement) amount.value = "";
    const body = await asJpeg(picked).catch(() => null);
    const said: Answer = body
      ? await fetch(`/api/receipt/${slug}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body })
          .then((r) => r.json() as Promise<Answer>)
          .catch(() => ({ error: "failed" }))
      : { error: "failed" };
    // What the seller typed meanwhile stays.
    if ("amount" in said && said.amount && amount instanceof HTMLInputElement && !amount.value) amount.value = formatUzs(BigInt(said.amount));
    setAnswer(said);
    setBusy(false);
  };

  const paid = answer && "kind" in answer && answer.kind === "paid" && answer.amount ? answer : undefined;
  const other = answer && !paid ? ("error" in answer ? answer.error : answer.kind === "paid" ? "failed" : answer.kind === "failed" ? "declined" : "other") : undefined;
  return (
    <div className="space-y-2">
      <input
        ref={file}
        type="file"
        accept="image/*"
        aria-label={t("button")}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = ""; // the same photo may be tried again
          if (picked) read(picked);
        }}
      />
      <button type="button" disabled={busy} onClick={() => file.current!.click()} className="btn rounded-lg px-4 py-2.5 text-sm">
        {busy ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : <Camera aria-hidden className="size-4" />}
        {t(busy ? "reading" : "button")}
      </button>
      <div aria-live="polite" className="text-xs text-pretty">
        {paid ? (
          <p className={paid.date && paid.date !== businessDate() ? "text-warn" : "text-soft"}>
            {t(!paid.date ? "foundNoDate" : paid.date === businessDate() ? "found" : "foundOther", { sum: formatUzs(BigInt(paid.amount!)), date: paid.date ? formatDate(paid.date) : "" })} {t("check")}
          </p>
        ) : other ? (
          <p className="text-warn">{t(other)}</p>
        ) : (
          <p className="text-dim">{t("privacy")}</p>
        )}
      </div>
    </div>
  );
}
