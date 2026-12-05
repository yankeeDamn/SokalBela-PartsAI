"use client";
import { ImportSteps } from "./ImportSteps";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "./Forms";
import {
  mappedImportRows,
  requiredColumns as required,
} from "@/modules/digitisation/import-preflight";
import { isPdf } from "@/modules/digitisation/read-source";
export function Importer({
  org,
  guided = false,
  onDocument,
}: {
  org: string;
  guided?: boolean;
  onDocument?: (file: File) => void;
}) {
  const router = useRouter();
  const [queued, setQueued] = useState(false);
  const [grid, setGrid] = useState<string[][]>([]),
    [mapping, setMapping] = useState<Record<string, string>>({}),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false),
    [nonTextCells, setNonTextCells] = useState<boolean[][]>([]);
  async function load(file?: File) {
    setQueued(false);
    setGrid([]);
    setNonTextCells([]);
    setMsg("");
    if (!file) return;
    setBusy(true);
    try {
      if (
        onDocument &&
        (isPdf(file) ||
          ["image/jpeg", "image/png", "image/webp"].includes(file.type))
      ) {
        if (isPdf(file) ? file.size > 12_000_000 : file.size > 3_000_000)
          throw Error("Choose a PDF up to 12 MB or an image up to 3 MB.");
        onDocument(file);
        return;
      }
      if (file.size > 256000) throw Error("Use a CSV or XLSX under 250 KB.");
      let rows: unknown[][];
      if (file.name.toLowerCase().endsWith(".csv")) {
        const { parse } = await import("csv-parse/browser/esm/sync");
        rows = parse(await file.text(), {
          bom: true,
          skip_empty_lines: true,
          max_record_size: 16000,
        });
      } else if (file.name.toLowerCase().endsWith(".xlsx")) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { unzipSync } = await import("fflate");
        let expanded = 0,
          count = 0;
        unzipSync(bytes, {
          filter: (e) => {
            expanded += e.originalSize;
            if (
              expanded > 2000000 ||
              ++count > 100 ||
              e.name.endsWith("vbaProject.bin")
            )
              throw Error("Workbook exceeds pilot limits.");
            return false;
          },
        });
        const { readSheet } = await import("read-excel-file/browser");
        rows = await readSheet(file);
      } else
        throw Error(
          onDocument
            ? "Choose a PDF, CSV, XLSX, JPEG, PNG or WebP file."
            : "Choose CSV or XLSX.",
        );
      if (
        rows.length < 2 ||
        rows.length > 251 ||
        rows.some((r) => r.length > 32)
      )
        throw Error(
          "Use one header row and 1–250 data rows, up to 32 columns.",
        );
      const headers = rows[0].map((v) => String(v ?? "").trim());
      if (headers.some((v) => !v) || new Set(headers).size !== headers.length)
        throw Error("Header names must be unique and nonempty.");
      const values = rows
        .slice(1)
        .map((row) =>
          row.map((v) =>
            typeof v === "string" ? v : v == null ? "" : String(v),
          ),
        );
      const n = headers.indexOf("original_part_number");
      if (n >= 0 && rows.slice(1).some((row) => typeof row[n] === "number"))
        throw Error(
          "Format part numbers as text in Excel to preserve leading zeros.",
        );
      setNonTextCells(
        rows
          .slice(1)
          .map((row) =>
            row.map((value) => value != null && typeof value !== "string"),
          ),
      );
      setGrid([headers, ...values]);
      setMapping(
        Object.fromEntries(
          required.map((k) => [k, headers.includes(k) ? k : ""]),
        ),
      );
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Cannot read the file");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="task">
      {guided && (
        <ImportSteps org={org} step={queued ? 3 : grid.length ? 2 : 1} />
      )}
      <label>
        {onDocument ? "Choose catalogue file" : "CSV or Excel catalogue"}
        <input
          type="file"
          disabled={busy}
          accept={
            onDocument
              ? ".csv,.xlsx,.pdf,image/png,image/jpeg,image/webp"
              : ".csv,.xlsx"
          }
          onChange={(e) => void load(e.target.files?.[0])}
        />
      </label>
      {!!grid.length && (
        <>
          <p>
            {grid.length - 1} rows. Map the required columns and check the first
            record.
          </p>
          {required.map((key) => (
            <label key={key}>
              {key.replaceAll("_", " ")}
              <select
                value={mapping[key]}
                onChange={(e) =>
                  setMapping({ ...mapping, [key]: e.target.value })
                }
              >
                <option value="">Choose column</option>
                {grid[0].map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
              <small>{grid[1][grid[0].indexOf(mapping[key])]}</small>
            </label>
          ))}
          <button
            disabled={busy || Object.values(mapping).some((v) => !v)}
            className="button primary"
            onClick={async () => {
              setBusy(true);
              try {
                const rows = mappedImportRows(grid, mapping, nonTextCells);
                await send("/api/v1/catalogue/import", { rows }, org);
                setGrid([]);
                setQueued(true);
                setMsg(
                  "Queued. Open the draft processing queue to create drafts.",
                );
                router.refresh();
              } catch (err) {
                setMsg(err instanceof Error ? err.message : "Import failed");
              } finally {
                setBusy(false);
              }
            }}
          >
            Queue draft import
          </button>
        </>
      )}
      <output>{msg}</output>
    </div>
  );
}
