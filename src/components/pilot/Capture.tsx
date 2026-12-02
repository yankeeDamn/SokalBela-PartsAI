"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { send } from "./Forms";

type Detector = {
  detect: (image: ImageBitmap) => Promise<{ rawValue: string }[]>;
};
type DetectorConstructor = new () => Detector;
type CreateWorker = typeof import("tesseract.js").createWorker;
type OCRWorker = Awaited<ReturnType<CreateWorker>>;

export function Capture({ org }: { org: string }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [markings, setMarkings] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        // The ordinary online application remains available.
      });
    }
  }, []);

  async function extract(mode: "ocr" | "barcode") {
    if (!file || busy) return;
    setBusy(true);
    setMessage("");
    let bitmap: ImageBitmap | undefined;
    let worker: OCRWorker | undefined;
    try {
      bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 16_000_000) {
        throw Error("Choose an image under 16 megapixels.");
      }
      let result = "";
      if (mode === "barcode") {
        const Detector = (
          window as Window & { BarcodeDetector?: DetectorConstructor }
        ).BarcodeDetector;
        if (!Detector) {
          throw Error(
            "Barcode scanning is unavailable here. Enter the number manually or use OCR.",
          );
        }
        result = (await new Detector().detect(bitmap))
          .map((item) => item.rawValue)
          .join(" ");
      } else {
        const { createWorker } = await import("tesseract.js");
        worker = await createWorker("eng", 1, {
          workerPath: "/ocr/worker.min.js",
          corePath: "/ocr",
          langPath: "/ocr",
          workerBlobURL: false,
          cacheMethod: "none",
        });
        result = (await worker.recognize(file)).data.text;
      }
      if (!result.trim()) {
        throw Error("No text found. Enter the markings manually.");
      }
      setMarkings(result.trim().slice(0, 1200));
      setMessage("Review and correct the markings before submitting.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to read image.",
      );
    } finally {
      bitmap?.close();
      await worker?.terminate().catch(() => undefined);
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (busy || !markings.trim()) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await send(
        "/api/v1/parts/identify",
        { markings: markings.trim() },
        org,
      );
      setMessage("Identification request saved · " + result.id);
      setMarkings("");
      setFile(null);
      form.reset();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="task" onSubmit={submit}>
      <p>
        Capture a part marking or barcode. Images stay on this device; only the
        text you confirm is submitted to your organization.
      </p>
      <label>
        Take a photo or select an image (up to 3 MB)
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          disabled={busy}
          onChange={(event) => {
            const next = event.target.files?.[0] ?? null;
            setFile(null);
            setMessage("");
            if (
              next &&
              (next.size > 3_000_000 ||
                !["image/jpeg", "image/png", "image/webp"].includes(next.type))
            ) {
              setMessage("Select a JPEG, PNG or WebP image up to 3 MB.");
              return;
            }
            setFile(next);
          }}
        />
      </label>
      <div className="actions">
        <button
          type="button"
          className="button secondary"
          disabled={!file || busy}
          onClick={() => void extract("ocr")}
        >
          Read markings (OCR)
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={!file || busy}
          onClick={() => void extract("barcode")}
        >
          Read barcode
        </button>
      </div>
      <label>
        Confirm part markings
        <textarea
          required
          maxLength={1200}
          value={markings}
          disabled={busy}
          onChange={(event) => setMarkings(event.target.value)}
        />
      </label>
      <button className="button primary" disabled={busy || !markings.trim()}>
        {busy ? "Working…" : "Submit identification request"}
      </button>
      <output aria-live="polite">{message}</output>
      <p>
        To install, use your browser’s Install app or Add to Home Screen menu if
        available.
      </p>
    </form>
  );
}
