"use client";
import { ImportSteps } from "./ImportSteps";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "./Forms";

import {
  isPdf,
  readSourcePage,
  textLimit,
} from "@/modules/digitisation/read-source";

const fields = [
  "manufacturer",
  "category",
  "original_part_number",
  "product_name",
  "source_owner",
  "document_reference",
  "permission_scope",
] as const;

export function Digitise({
  org,
  guided = false,
  manufacturers,
  categories,
  initialFile,
}: {
  initialFile?: File;
  org: string;
  guided?: boolean;
  manufacturers: string[];
  categories: string[];
}) {
  const [queued, setQueued] = useState(false);
  const [text, setText] = useState("");
  const [pickerKey, setPickerKey] = useState(0);
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  const [page, setPage] = useState("1");
  const [pages, setPages] = useState<number>();
  const [pageRead, setPageRead] = useState(false);
  const pdf = file && isPdf(file);

  function selectSource(next: File | null) {
    setFile(next);
    setQueued(false);
    if (!next) setPickerKey((n) => n + 1);
    setPage("1");
    setPages(undefined);
    setPageRead(false);
    setText("");
    setMessage("");
  }

  async function extract() {
    if (!file || busy) return;
    setBusy(true);
    setPageRead(false);
    setQueued(false);
    setMessage("");
    setText("");
    try {
      const result = await readSourcePage(file, Number(page));
      if (!result.text.trim())
        throw Error(
          "No readable markings found. Enter the information manually.",
        );
      setPages(result.pages);
      setText(result.text.trim().slice(0, textLimit));
      setPageRead(true);
      const details =
        result.confidence === null
          ? "PDF text extracted."
          : `OCR confidence ${Math.round(result.confidence)}%.`;
      setMessage(
        details +
          (result.text.length > textLimit
            ? " Showing the first 12,000 characters."
            : "") +
          " Review the markings before queuing a draft.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to read this source.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="task">
      {guided && (
        <ImportSteps org={org} step={queued ? 3 : file || text ? 2 : 1} />
      )}
      <p>Choose an authorized source. The file is read on this device.</p>
      <p className="management-hint">
        Read a page and check its markings before queuing a draft.
      </p>
      {manufacturers.length === 0 && (
        <p className="management-hint">
          No manufacturers yet. Add one before processing.
        </p>
      )}
      <datalist id="digitise-manufacturers">
        {manufacturers.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="digitise-categories">
        {categories.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {!initialFile && (
        <label>
          Source image or PDF
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf,.pdf"
            disabled={busy}
            key={pickerKey}
            onChange={(e) => selectSource(e.target.files?.[0] ?? null)}
          />
        </label>
      )}
      {file && (
        <button
          type="button"
          className="text-link"
          disabled={busy}
          onClick={() => selectSource(null)}
        >
          Clear source and enter manually
        </button>
      )}
      {pdf && (
        <label>
          PDF page {pages ? `(1–${pages})` : ""}
          <input
            type="number"
            min={1}
            max={pages}
            step={1}
            disabled={busy}
            value={page}
            onChange={(e) => {
              setPage(e.target.value);
              setPageRead(false);
              setText("");
              setMessage("");
            }}
          />
        </label>
      )}
      <button
        type="button"
        className="button secondary"
        disabled={!file || busy}
        onClick={() => void extract()}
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
        key={[file?.name, file?.lastModified, page].join("|")}
        className="task"
        onChange={() => setQueued(false)}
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
            if (pdf && !pageRead)
              throw Error("Read and confirm the selected PDF page first.");
            if (pdf) row.page = page;
            await send("/api/v1/catalogue/import", { rows: [row] }, org);
            setMessage("Queued draft row. Process and review in operations.");
            setQueued(true);
            form.reset();
            router.refresh();
          } catch (error) {
            const detail = error instanceof Error ? error.message : "Failed.";
            setMessage(detail);
          } finally {
            setBusy(false);
          }
        }}
      >
        {fields.map((key) => (
          <label key={key}>
            {key.replaceAll("_", " ")}
            <input
              required
              name={key}
              list={
                key === "manufacturer"
                  ? "digitise-manufacturers"
                  : key === "category"
                    ? "digitise-categories"
                    : undefined
              }
              defaultValue={
                key === "document_reference" ? file?.name : undefined
              }
              maxLength={1200}
            />
          </label>
        ))}
        <label>
          <input type="checkbox" required /> I checked the markings, source and
          permission for this draft.
        </label>
        <button
          className="button primary"
          disabled={busy || Boolean(pdf && !pageRead)}
        >
          Queue reviewed draft row
        </button>
      </form>
      <output aria-live="polite">{message}</output>
    </div>
  );
}
