"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  applyInitialSuggestions,
  completedDiagramRows,
  diagramRows,
  pdfComponentCandidates,
  spreadsheetDiagramRows,
} from "@/modules/epc/initial-rows";
import { epcRegion, type EpcItem } from "@/modules/epc/schema";

export function OriginalDiagram({
  org,
  manufacturers,
}: {
  org: string;
  manufacturers: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [image, setImage] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPage, setPdfPage] = useState("1");
  const [tablePage, setTablePage] = useState("1");
  const [pdfText, setPdfText] = useState("");
  const [unmatchedLines, setUnmatchedLines] = useState<string[]>([]);
  const [sourceReference, setSourceReference] = useState("");
  const [rows, setRows] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [suggestions, setSuggestions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [repeated, setRepeated] = useState<
    Record<string, { x: number; y: number }[]>
  >({});
  const [repeatChecked, setRepeatChecked] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [ignoreTable, setIgnoreTable] = useState(true);
  const [manualItem, setManualItem] = useState("");
  const [scanMargins, setScanMargins] = useState({
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
  });
  const [cropMode, setCropMode] = useState<"dark" | "color">("dark");
  const [cropSuggestions, setCropSuggestions] = useState<
    Record<string, NonNullable<EpcItem["region"]>>
  >({});
  const [reviewedCrops, setReviewedCrops] = useState<
    Record<string, NonNullable<EpcItem["region"]>>
  >({});
  const [cropExcluded, setCropExcluded] = useState<string[]>([]);
  let previewRows: ReturnType<typeof diagramRows> = [];
  try {
    previewRows = diagramRows(rows);
  } catch {
    // The editable text may be incomplete while typing.
  }
  const numberGroups = new Map<string, typeof previewRows>();
  for (const item of previewRows) {
    const key = item.number.toLowerCase();
    if (key) numberGroups.set(key, [...(numberGroups.get(key) ?? []), item]);
  }
  const conflictingNumbers = [...numberGroups.values()].filter(
    (group) => new Set(group.map((item) => item.name.toLowerCase())).size > 1,
  );
  const missingRows = previewRows.filter((item) => item.points[0] === null);
  const target =
    missingRows.find((item) => item.item === manualItem) ?? missingRows[0];
  const accepted = Object.keys(suggestions).filter(
    (item) => !excluded.includes(item),
  );

  function changeRows(value: string) {
    setRows(value);
    setReviewed(false);
    setSuggestions({});
    setRepeated({});
    setRepeatChecked([]);
    setExcluded([]);
    setCropSuggestions({});
    setReviewedCrops({});
    setCropExcluded([]);
  }

  async function loadSpreadsheet(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (file.size > 256000) throw Error("Use a CSV or XLSX under 250 KB.");
      let grid: unknown[][];
      if (file.name.toLowerCase().endsWith(".csv")) {
        const { parse } = await import("csv-parse/browser/esm/sync");
        grid = parse(await file.text(), {
          bom: true,
          skip_empty_lines: true,
          max_record_size: 16000,
        });
      } else if (file.name.toLowerCase().endsWith(".xlsx")) {
        const { unzipSync } = await import("fflate");
        let expanded = 0;
        let count = 0;
        unzipSync(new Uint8Array(await file.arrayBuffer()), {
          filter: (entry) => {
            expanded += entry.originalSize;
            if (
              expanded > 2000000 ||
              ++count > 100 ||
              entry.name.endsWith("vbaProject.bin")
            )
              throw Error("Workbook exceeds pilot limits.");
            return false;
          },
        });
        const { readSheet } = await import("read-excel-file/browser");
        grid = await readSheet(file);
      } else throw Error("Choose CSV or XLSX.");
      const text = spreadsheetDiagramRows(grid);
      changeRows(text);
      setMessage("Loaded component rows. Review against the source.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  async function loadPdfDiagram() {
    if (!pdfFile || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (previewRows.some((item) => item.points[0] !== null))
        throw Error(
          "Clear existing row coordinates before changing the diagram.",
        );
      const { renderDiagramPage } =
        await import("@/modules/digitisation/read-source");
      const result = await renderDiagramPage(pdfFile, Number(pdfPage));
      setImage(result.image);
      setReviewed(false);
      setSuggestions({});
      setRepeated({});
      setRepeatChecked([]);
      setExcluded([]);
      setCropSuggestions({});
      setReviewedCrops({});
      setCropExcluded([]);
      setScanMargins({ left: 0, top: 0, right: 0, bottom: 0 });
      setSourceReference(pdfFile.name + " / diagram page " + pdfPage);
      setMessage("Loaded PDF page " + pdfPage + " of " + result.pages + ".");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "PDF render failed");
    } finally {
      setBusy(false);
    }
  }

  async function extractPdfTable() {
    if (!pdfFile || busy) return;
    setBusy(true);
    setPdfText("");
    setUnmatchedLines([]);
    setMessage("");
    try {
      const { readSourcePage, textLimit } =
        await import("@/modules/digitisation/read-source");
      const result = await readSourcePage(pdfFile, Number(tablePage), true);
      if (result.text.length > textLimit)
        throw Error("Table text exceeds the review limit.");
      setPdfText(result.text);
      setMessage(
        "Read table page " +
          tablePage +
          " of " +
          result.pages +
          ". Review the extracted text before importing rows.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "PDF read failed");
    } finally {
      setBusy(false);
    }
  }

  async function scan() {
    if (busy || !image) return;
    setBusy(true);
    setReviewed(false);
    setSuggestions({});
    setRepeated({});
    setRepeatChecked([]);
    setExcluded([]);
    setMessage("Scanning printed reference labels…");
    try {
      const missing = diagramRows(rows)
        .filter((item) => item.points[0] === null)
        .map((item) => item.item);
      if (!missing.length) throw Error("All rows already have positions.");
      const { readMarkerSuggestions } =
        await import("@/modules/epc/read-markers");
      let tableCells = 0;
      let repeats: typeof repeated = {};
      const result = await readMarkerSuggestions(
        image,
        missing,
        scanMargins,
        ignoreTable,
        (count) => {
          tableCells = count;
        },
        (candidates) => {
          repeats = candidates;
        },
      );
      setRepeated(repeats);
      setSuggestions(result);
      setMessage(
        Object.keys(result).length +
          " unique suggestions; " +
          Object.keys(repeats).length +
          " repeated references to inspect. " +
          tableCells +
          " likely table cells ignored. Review the diagram before accepting.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Scan failed");
    } finally {
      setBusy(false);
    }
  }

  async function suggestCrops() {
    if (!image || busy || missingRows.length || !previewRows.length) return;
    setBusy(true);
    setCropSuggestions({});
    setCropExcluded([]);
    try {
      const items = completedDiagramRows(rows);
      const { readRegionSuggestions } =
        await import("@/modules/epc/read-regions");
      const result = await readRegionSuggestions(
        image,
        items
          .filter((item) => item.points.length === 1)
          .map((item) => ({ item: item.item, point: item.points[0] })),
        cropMode,
        scanMargins,
      );
      const valid = Object.fromEntries(
        Object.entries(result).filter(
          ([item, region]) =>
            !Object.hasOwn(reviewedCrops, item) &&
            epcRegion.safeParse(region).success,
        ),
      );
      setCropSuggestions(valid);
      setMessage(
        Object.keys(valid).length + " optional crop suggestions. Review each.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Crop scan failed");
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const items = completedDiagramRows(rows).map((item) => ({
        ...item,
        region: reviewedCrops[item.item],
      }));
      if (!reviewed) throw Error("Confirm reviewed positions and rights.");
      const response = await fetch("/api/epc/image", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-organization": org,
        },
        body: JSON.stringify({
          operation: "import",
          manufacturer: fields.get("manufacturer"),
          title: fields.get("title"),
          source: fields.get("source"),
          rights: fields.get("rights"),
          confirmPrivate: fields.get("confirm") === "on",
          image: image.split(",")[1],
          items,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Import failed");
      router.push("/admin/epc/?org=" + org + "&assembly=" + result.id);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="task" onSubmit={save}>
      <p>
        Build a private interactive assembly from your own drawing or an
        authorized image. Import component rows and review positions; no fitment
        is inferred.
      </p>
      <label>
        Manufacturer
        <select name="manufacturer" required>
          <option value="">Select manufacturer</option>
          {manufacturers.map((manufacturer) => (
            <option key={manufacturer.id} value={manufacturer.id}>
              {manufacturer.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Assembly title
        <input name="title" required maxLength={160} />
      </label>
      <label>
        Original artwork source
        <input
          name="source"
          required
          maxLength={1200}
          value={sourceReference}
          onChange={(event) => setSourceReference(event.target.value)}
        />
      </label>
      <label>
        Usage rights reference
        <input name="rights" required maxLength={1200} />
      </label>
      <details className="workspace-panel">
        <summary>Use a manufacturer PDF catalogue</summary>
        <p>
          Choose the original authorized PDF (up to 12 MB). Render its diagram
          page and read the parts table separately. Processing stays local.
        </p>
        <label>
          PDF catalogue
          <input
            type="file"
            accept=".pdf,application/pdf"
            disabled={busy}
            onChange={(event) => {
              setPdfFile(event.target.files?.[0] ?? null);
              setPdfText("");
              setUnmatchedLines([]);
            }}
          />
        </label>
        <label>
          Diagram page
          <input
            type="number"
            min={1}
            value={pdfPage}
            disabled={busy}
            onChange={(event) => setPdfPage(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="button secondary"
          disabled={busy || !pdfFile}
          onClick={() => void loadPdfDiagram()}
        >
          Load PDF diagram page
        </button>
        <label>
          Parts table page
          <input
            type="number"
            min={1}
            value={tablePage}
            disabled={busy}
            onChange={(event) => {
              setTablePage(event.target.value);
              setPdfText("");
              setUnmatchedLines([]);
              setMessage(
                "Extract the selected table page before importing rows.",
              );
            }}
          />
        </label>
        <button
          type="button"
          className="button secondary"
          disabled={busy || !pdfFile}
          onClick={() => void extractPdfTable()}
        >
          Extract PDF table text
        </button>
        {pdfText && (
          <>
            <label>
              Extracted source text (review against the PDF)
              <textarea readOnly value={pdfText} rows={8} />
            </label>
            <button
              type="button"
              className="button secondary"
              disabled={busy || !!rows.trim()}
              onClick={() => {
                try {
                  const result = pdfComponentCandidates(pdfText);
                  if (result.rows) changeRows(result.rows);
                  setUnmatchedLines(result.unmatched);
                  setMessage(
                    "Review suggested rows against the source. " +
                      result.unmatched.length +
                      " source lines were not matched. Add missing rows manually.",
                  );
                } catch (error) {
                  setMessage(
                    error instanceof Error ? error.message : "Invalid table",
                  );
                }
              }}
            >
              Suggest component rows from extracted text
            </button>
            {unmatchedLines.length > 0 && (
              <details open>
                <summary>
                  Review {unmatchedLines.length} unmatched source lines
                </summary>
                <p>
                  Compare these lines with the original table. Add or correct
                  rows below; do not guess missing cells.
                </p>
                <textarea
                  aria-label="Unmatched source lines"
                  readOnly
                  value={unmatchedLines.join("\n")}
                  rows={5}
                />
              </details>
            )}
            <p>
              Clear the editable component list first if you want to replace it.
              Check every row against the manufacturer source.
            </p>
          </>
        )}
      </details>
      <label>
        Original or authorized PNG, JPEG or WebP (up to 5 MB; 4096 pixels per
        side)
        <input
          type="file"
          required={!image}
          disabled={busy}
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            if (previewRows.some((item) => item.points[0] !== null)) {
              event.target.value = "";
              setMessage(
                "Clear existing row coordinates before changing the diagram.",
              );
              return;
            }
            setImage("");
            setReviewed(false);
            setSuggestions({});
            setRepeated({});
            setRepeatChecked([]);
            setExcluded([]);
            setCropSuggestions({});
            setReviewedCrops({});
            setCropExcluded([]);
            setScanMargins({ left: 0, top: 0, right: 0, bottom: 0 });
            const file = event.target.files?.[0];
            if (!file || file.size > 5000000) {
              setMessage("Choose an upright PNG, JPEG or WebP up to 5 MB.");
              return;
            }
            const reader = new FileReader();
            reader.onload = () => setImage(String(reader.result));
            reader.onerror = () =>
              setMessage("Unable to read the selected image.");
            reader.readAsDataURL(file);
          }}
        />
      </label>
      {image && (
        <div className="epc-stage">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="Private source preview" />
          {target && !busy && (
            <button
              type="button"
              aria-label={"Place initial marker " + target.item}
              style={{
                position: "absolute",
                inset: 0,
                background: "transparent",
                border: 0,
                cursor: "crosshair",
              }}
              onClick={(event) => {
                if (event.detail === 0) return;
                const rect = event.currentTarget.getBoundingClientRect();
                const x = ((event.clientX - rect.left) / rect.width) * 100;
                const y = ((event.clientY - rect.top) / rect.height) * 100;
                try {
                  changeRows(
                    applyInitialSuggestions(rows, {
                      [target.item]: { x, y },
                    }),
                  );
                  setMessage("Placed reference " + target.item);
                } catch (error) {
                  setMessage(
                    error instanceof Error ? error.message : "Invalid position",
                  );
                }
              }}
            />
          )}
          {previewRows.flatMap((item) =>
            item.points.flatMap((point) =>
              point
                ? [
                    <span
                      key={item.item + ":" + point.x + ":" + point.y}
                      className="epc-marker"
                      style={{
                        left: point.x + "%",
                        top: point.y + "%",
                        pointerEvents: "none",
                      }}
                    >
                      {item.item}
                    </span>,
                  ]
                : [],
            ),
          )}
          {accepted.map((item) => (
            <span
              key={item}
              className="epc-marker active"
              style={{
                left: suggestions[item].x + "%",
                top: suggestions[item].y + "%",
                pointerEvents: "none",
              }}
            >
              {item}
            </span>
          ))}
        </div>
      )}
      <label>
        Import component list (CSV or XLSX, first sheet)
        <input
          type="file"
          accept=".csv,.xlsx"
          disabled={busy}
          onChange={(event) => void loadSpreadsheet(event.target.files?.[0])}
        />
      </label>
      <p>
        Spreadsheet headers: item, part_number, name, optionally x and y, then
        quantity and note. Format identifiers as text to preserve leading zeros.
        Import replaces editable rows below, not saved assemblies.
      </p>
      <label>
        Component rows (tab separated: item, part number, name, X%, Y%, optional
        quantity, private note, optional additional marker JSON)
        <textarea
          required
          value={rows}
          disabled={busy}
          onChange={(event) => changeRows(event.target.value)}
          rows={6}
        />
      </label>
      <p>
        Leave both coordinates blank to suggest missing positions. Leave
        quantity blank if not stated by the source. Notes stay private.
      </p>
      {previewRows.length > 0 && (
        <p>
          {previewRows.length - missingRows.length} of {previewRows.length}{" "}
          references placed.{" "}
          {previewRows.reduce(
            (n, item) => n + item.points.filter(Boolean).length,
            0,
          )}{" "}
          total markers.
        </p>
      )}
      {conflictingNumbers.length > 0 && (
        <details open className="workspace-panel">
          <summary>Review repeated part numbers with different names</summary>
          <p>
            Compare these references against the original source. Do not merge
            them or invent a replacement number.
          </p>
          {conflictingNumbers.map((group) => (
            <p key={group[0].number}>
              {group[0].number}:{" "}
              {group.map((item) => item.item + " — " + item.name).join("; ")}
            </p>
          ))}
        </details>
      )}
      {image && target && (
        <label>
          Component to map manually
          <select
            value={target.item}
            disabled={busy}
            onChange={(event) => setManualItem(event.target.value)}
          >
            {missingRows.map((item) => (
              <option key={item.item} value={item.item}>
                {item.item} · {item.name}
              </option>
            ))}
          </select>
          Click the matching reference on the image above.
        </label>
      )}
      <details>
        <summary>Limit OCR to diagram area (optional)</summary>
        <p>Exclude table edges without changing the source image.</p>
        {(["left", "top", "right", "bottom"] as const).map((side) => (
          <label key={side}>
            Ignore {side} edge (%)
            <input
              type="number"
              min={0}
              max={90}
              step={1}
              disabled={busy}
              value={scanMargins[side]}
              onChange={(event) => {
                setScanMargins((old) => ({
                  ...old,
                  [side]: Math.max(0, Math.min(90, Number(event.target.value))),
                }));
                setSuggestions({});
                setRepeated({});
                setRepeatChecked([]);
                setExcluded([]);
                setCropSuggestions({});
                setCropExcluded([]);
              }}
            />
          </label>
        ))}
      </details>
      <label>
        <input
          type="checkbox"
          checked={ignoreTable}
          disabled={busy}
          onChange={(event) => {
            setIgnoreTable(event.target.checked);
            setSuggestions({});
            setRepeated({});
            setRepeatChecked([]);
            setExcluded([]);
          }}
        />{" "}
        Ignore likely parts-table reference cells
      </label>
      <button
        type="button"
        className="button secondary"
        disabled={busy || !image || !rows.trim()}
        onClick={() => void scan()}
      >
        Suggest missing initial markers (OCR)
      </button>
      {Object.keys(repeated).length > 0 && (
        <details open className="workspace-panel">
          <summary>Review repeated reference positions</summary>
          <p>
            Select only labels that genuinely identify the same component. Each
            accepted position becomes a separate marker, not a new part.
            Quantities are not used to infer marker counts.
          </p>
          {Object.entries(repeated).map(([item, points]) => (
            <fieldset key={item}>
              <legend>
                Reference {item} · {points.length} candidates
              </legend>
              {points.map((point, index) => {
                const key = item + ":" + index;
                return (
                  <label key={key}>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={repeatChecked.includes(key)}
                      onChange={(event) =>
                        setRepeatChecked((old) =>
                          event.target.checked
                            ? [...old, key]
                            : old.filter((value) => value !== key),
                        )
                      }
                    />{" "}
                    Position {index + 1}: {point.x.toFixed(1)}%,{" "}
                    {point.y.toFixed(1)}%
                    <svg
                      role="img"
                      aria-label={
                        "Repeated label " + item + " position " + (index + 1)
                      }
                      viewBox={`${Math.max(0, Math.min(88, point.x - 6))} ${Math.max(0, Math.min(88, point.y - 6))} 12 12`}
                      style={{ width: 100, height: 100 }}
                    >
                      <image
                        href={image}
                        width={100}
                        height={100}
                        preserveAspectRatio="none"
                      />
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={1.4}
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth={0.3}
                      />
                    </svg>
                  </label>
                );
              })}
            </fieldset>
          ))}
          <button
            type="button"
            className="button secondary"
            disabled={busy || !repeatChecked.length}
            onClick={() => {
              try {
                const chosen = Object.fromEntries(
                  Object.entries(repeated)
                    .map(
                      ([item, points]) =>
                        [
                          item,
                          points.filter((_, index) =>
                            repeatChecked.includes(item + ":" + index),
                          ),
                        ] as const,
                    )
                    .filter(([, points]) => points.length),
                );
                setRows(applyInitialSuggestions(rows, {}, chosen));
                setReviewed(false);
                setRepeated((old) =>
                  Object.fromEntries(
                    Object.entries(old).filter(
                      ([item]) => !Object.hasOwn(chosen, item),
                    ),
                  ),
                );
                setRepeatChecked([]);
                setCropSuggestions({});
                setReviewedCrops({});
                setCropExcluded([]);
                setMessage("Reviewed repeated positions applied.");
              } catch (error) {
                setMessage(
                  error instanceof Error ? error.message : "Invalid positions",
                );
              }
            }}
          >
            Apply reviewed repeated positions
          </button>
        </details>
      )}
      {Object.keys(suggestions).length > 0 && (
        <details open>
          <summary>
            Review suggested positions ({accepted.length} selected)
          </summary>
          {Object.entries(suggestions).map(([item, point]) => (
            <label key={item}>
              <input
                type="checkbox"
                checked={!excluded.includes(item)}
                onChange={(event) =>
                  setExcluded((old) =>
                    event.target.checked
                      ? old.filter((value) => value !== item)
                      : [...old, item],
                  )
                }
              />{" "}
              Reference {item}: {point.x.toFixed(1)}%, {point.y.toFixed(1)}%
            </label>
          ))}
          <button
            type="button"
            className="button secondary"
            disabled={busy || !accepted.length}
            onClick={() => {
              try {
                setRows(
                  applyInitialSuggestions(
                    rows,
                    Object.fromEntries(
                      accepted.map((item) => [item, suggestions[item]]),
                    ),
                  ),
                );
                setReviewed(false);
                setSuggestions({});
                setExcluded([]);
                setCropSuggestions({});
                setReviewedCrops({});
                setCropExcluded([]);
                setMessage(
                  "Reviewed suggestions applied. Complete missing rows.",
                );
              } catch (error) {
                setMessage(
                  error instanceof Error ? error.message : "Invalid rows",
                );
              }
            }}
          >
            Apply reviewed suggestions
          </button>
        </details>
      )}
      {image && previewRows.length > 0 && !missingRows.length && (
        <details className="workspace-panel">
          <summary>Optional component crops</summary>
          <label>
            Artwork detection
            <select
              value={cropMode}
              disabled={busy}
              onChange={(event) => {
                setCropMode(event.target.value === "color" ? "color" : "dark");
                setCropSuggestions({});
                setCropExcluded([]);
              }}
            >
              <option value="dark">Dark or monochrome artwork</option>
              <option value="color">Color artwork</option>
            </select>
          </label>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => void suggestCrops()}
          >
            Suggest initial component crops
          </button>
          <p>
            {Object.keys(reviewedCrops).length} reviewed crops. These are source
            regions, not independent component photographs.
          </p>
          {Object.entries(cropSuggestions).map(([item, region]) => (
            <label key={item}>
              <input
                type="checkbox"
                checked={!cropExcluded.includes(item)}
                onChange={(event) =>
                  setCropExcluded((old) =>
                    event.target.checked
                      ? old.filter((value) => value !== item)
                      : [...old, item],
                  )
                }
              />{" "}
              Component {item}
              <svg
                role="img"
                aria-label={"Suggested initial crop for " + item}
                viewBox={`${region.x} ${region.y} ${region.width} ${region.height}`}
                style={{ width: 100, height: 72 }}
              >
                <image
                  href={image}
                  width={100}
                  height={100}
                  preserveAspectRatio="none"
                />
              </svg>
            </label>
          ))}
          {Object.keys(cropSuggestions).length > 0 && (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                setReviewedCrops((old) => ({
                  ...old,
                  ...Object.fromEntries(
                    Object.entries(cropSuggestions).filter(
                      ([item]) => !cropExcluded.includes(item),
                    ),
                  ),
                }));
                setCropSuggestions({});
                setReviewed(false);
              }}
            >
              Accept reviewed initial crops
            </button>
          )}
          {Object.keys(reviewedCrops).length > 0 && (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                setReviewedCrops({});
                setReviewed(false);
              }}
            >
              Clear reviewed crops
            </button>
          )}
        </details>
      )}
      <label>
        <input
          type="checkbox"
          name="confirm"
          required
          checked={reviewed}
          onChange={(event) => setReviewed(event.target.checked)}
        />{" "}
        I confirm private evaluation rights and reviewed component positions.
      </label>
      <button
        className="button primary"
        disabled={busy || !image || !previewRows.length || !!missingRows.length}
      >
        {busy ? "Processing image…" : "Create private diagram"}
      </button>
      <output role="status">{message}</output>
    </form>
  );
}
