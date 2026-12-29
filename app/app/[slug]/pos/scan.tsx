"use client";

import { ScanBarcode, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { codeOf, isValidImei } from "@/lib/imei";

// The browser's own reader: Chrome on Android has it, TypeScript does not know it yet.
type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
const reader = () => (globalThis as { BarcodeDetector?: new (options: { formats: string[] }) => Detector }).BarcodeDetector;
const never = () => () => {};

// Reads the IMEI or serial number off a phone's box with the camera. The picture stays on the device.
// shortcut: where the browser has no reader (iPhone, computers) there is no button, and the code is typed, or read by
// iPhone's own "Scan Text" in the field; a decoder library would be the upgrade.
export function Scan({ onCode }: { onCode: (code: string) => void }) {
  const t = useTranslations("pos.scan");
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [open, setOpen] = useState(false);
  const [codes, setCodes] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const able = useSyncExternalStore(never, () => !!reader() && !!navigator.mediaDevices, () => false);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let over = false;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    (async () => {
      const detector = new (reader()!)({ formats: ["code_128", "code_39", "data_matrix"] });
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } } });
      if (over) return stop(); // closed while the browser was asking
      video.current!.srcObject = stream;
      await video.current!.play();
      const look = async () => {
        const seen = await detector.detect(video.current!).catch(() => []); // one bad frame is not the end
        if (over) return;
        const found = seen.flatMap(({ rawValue }) => codeOf(rawValue) ?? []);
        // A box has several codes (two SIMs, the serial number): the seller picks, so none is taken by chance.
        // New ones go below: a button must not move under the finger.
        if (found.length) setCodes((old) => (found.every((f) => old.includes(f)) ? old : [...new Set([...old, ...found])]));
        timer = setTimeout(look, 200);
      };
      await look();
    })().catch(fail);
    function fail() {
      stop();
      if (!over) setFailed(true);
    }
    return () => {
      over = true;
      clearTimeout(timer);
      stop();
    };
  }, [open]);

  if (!able) return null;
  return (
    <>
      <button
        type="button"
        aria-label={t("open")}
        onClick={() => {
          setOpen(true);
          dialog.current!.showModal();
        }}
        className="press grid size-10 shrink-0 place-items-center rounded-lg border border-line"
      >
        <ScanBarcode aria-hidden className="size-4" />
      </button>
      <dialog ref={dialog} aria-labelledby={title} onClose={() => {
          setOpen(false);
          setCodes([]);
          setFailed(false);
        }} onClick={(e) => e.target === e.currentTarget && dialog.current!.close()} className="sheet text-left">
        <div className="space-y-3 p-5">
          <h2 id={title} className="pr-10 text-lg leading-tight font-medium">
            {t("open")}
          </h2>
          {failed ? (
            <p role="alert" className="text-sm text-warn">
              {t("failed")}
            </p>
          ) : (
            <>
              <video ref={video} muted playsInline className="aspect-video w-full rounded-xl bg-inset object-cover" />
              <p aria-live="polite" className="text-sm text-dim">
                {codes.length ? t("pick") : t("lead")}
              </p>
            </>
          )}
          {codes.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                onCode(code);
                dialog.current!.close();
              }}
              className="btn w-full justify-between rounded-lg px-4 py-3 text-sm"
            >
              <span className="font-mono break-all">{code}</span>
              <span className="text-xs text-dim">{isValidImei(code) ? "IMEI" : "S/N"}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => dialog.current!.close()} aria-label={t("close")} className="press absolute top-3 right-3 grid size-10 place-items-center rounded-lg text-dim hover:bg-white/10 hover:text-white">
          <X aria-hidden className="size-4" />
        </button>
      </dialog>
    </>
  );
}
