"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "./Forms";

type CreateWorker = typeof import("tesseract.js").createWorker;
type OCRWorker = Awaited<ReturnType<CreateWorker>>;

const fields = [
  "manufacturer",
  "category",
  "original_part_number",
  "product_name",
  "source_owner",
  "document_reference",
  "permission_scope",
] as const;

export function Digitise({ org }: { org: string }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function readImage() {
    if (!file || busy) return;
    setBusy(true);
    setMessage("");
    let worker: OCRWorker | undefined;
    try {
      if (
        file.size > 3_000_000 ||
        !["image/png", "image/jpeg", "image/webp"].includes(file.type)
      )
        throw Error("Choose a supported image up to 3 MB.");
      const bitmap = await createImageBitmap(file);
      const pixels = bitmap.width * bitmap.height;
      bitmap.close();
      if (pixels > 16_000_000) throw Error("Image exceeds 16 megapixels.");
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker("eng", 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr",
        langPath: "/ocr",
        workerBlobURL: false,
        cacheMethod: "none",
      });
      const result = await worker.recognize(file);
      setText(result.data.text.slice(0, 12000));
      setMessage("Review the extraction. Nothing has been submitted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "OCR failed.");
    } finally {
      await worker?.terminate().catch(() => undefined);
      setBusy(false);
    }
  }

  return (
    <div className="task">
      <p>
        Extract text locally from an authorized image or PDF page screenshot,
        or paste text copied from an authorized PDF. Review the source and
        transcribe each row into the draft form. OCR never publishes parts.
      </p>
      <label>
        Source image
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>
      <button
        type="button"
        className="button secondary"
        disabled={!file || busy}
        onClick={() => void readImage()}
      >
        Extract text locally
      </button>
      <label>
        Review extracted source text
        <textarea
          value={text}
          maxLength={12000}
          rows={8}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <form
        className="task"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const values = new FormData(form);
          if (busy) return;
          setBusy(true);
          try {
            const row = Object.fromEntries(
              fields.map((key) => [key, String(values.get(key) ?? "").trim()]),
            );
            await send("/api/v1/catalogue/import", { rows: [row] }, org);
            setMessage("Queued draft row. Process and review in operations.");
            form.reset();
            router.refresh();
          } catch (error) {
            setMessage(
              error instanceof Error ? error.message : "Queue failed.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {fields.map((key) => (
          <label key={key}>
            {key.replaceAll("_", " ")}
            <input required name={key} maxLength={1200} />
          </label>
        ))}
        <button className="button primary" disabled={busy}>
          Queue reviewed draft row
        </button>
      </form>
      <output aria-live="polite">{message}</output>
    </div>
  );
}
