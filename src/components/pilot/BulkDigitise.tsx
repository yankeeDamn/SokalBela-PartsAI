"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "./Forms";
import {
  isPdf,
  readSourcePage,
  textLimit,
} from "@/modules/digitisation/read-source";
import {
  completeRow,
  draftRows,
  parseCataloguePage,
  repeatedNumbers,
  type CatalogueRow,
} from "@/modules/digitisation/catalogue-rows";
import { normalizePartNumber } from "@/modules/search/normalize";

const priceKinds = [
  "Dealer basic (without GST)",
  "Retailer basic (without GST)",
  "MRP without GST",
  "MRP with GST",
];

type SourcePage = {
  page: number;
  text: string;
  unmatched: number;
  truncated: boolean;
};

export function BulkDigitise({
  org,
  manufacturers,
  categories,
  initialFile,
}: {
  initialFile?: File;
  org: string;
  manufacturers: string[];
  categories: string[];
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [first, setFirst] = useState("1");
  const [last, setLast] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [rows, setRows] = useState<CatalogueRow[]>([]);
  const [pages, setPages] = useState<SourcePage[]>([]);
  const [queued, setQueued] = useState<string[]>([]);
  const [sentNumbers, setSentNumbers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [visiblePage, setVisiblePage] = useState("");
  const [priceLabels, setPriceLabels] = useState(["", "", "", ""]);
  const duplicates = repeatedNumbers(rows);
  const selected = rows.filter((row) => row.selected).length;

  function resetPreview() {
    setRows([]);
    setPages([]);
    setQueued([]);
    setSentNumbers([]);
    setConfirmed(false);
    setVisiblePage("");
    setPriceLabels(["", "", "", ""]);
    setMessage("");
  }

  function edit(id: string, update: Partial<CatalogueRow>) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...update } : row)),
    );
    setConfirmed(false);
  }

  async function read() {
    if (!file || busy) return;
    if (queued.length)
      return setMessage("Choose the next page range using the next batch button.");
    setRows([]);
    setPages([]);
    setConfirmed(false);
    setVisiblePage("");
    setPriceLabels(["", "", "", ""]);
    setMessage("");
    setBusy(true);
    try {
      if (!isPdf(file)) throw Error("Choose a PDF source.");
      const start = Number(first);
      if (!Number.isSafeInteger(start) || start < 1)
        throw Error("Enter a valid starting page.");
      const initial = await readSourcePage(file, start);
      setPageCount(initial.pages);
      const end = last ? Number(last) : Math.min(initial.pages, start + 19);
      if (
        !Number.isSafeInteger(end) ||
        end < start ||
        end > initial.pages ||
        end - start >= 20
      )
        throw Error("Choose up to 20 valid PDF pages per preview.");
      const candidates: CatalogueRow[] = [];
      const sources: SourcePage[] = [];
      for (let page = start; page <= end; page++) {
        setMessage("Reading page " + page + " of " + end + "…");
        const result =
          page === start ? initial : await readSourcePage(file, page);
        const truncated = result.text.length > textLimit;
        const raw = result.text.slice(0, textLimit);
        const safe = truncated ? raw.slice(0, raw.lastIndexOf("\n") + 1) : raw;
        const parsed = parseCataloguePage(safe, page, categories);
        candidates.push(...parsed.rows);
        if (candidates.length > 500)
          throw Error("Choose fewer pages: preview limit is 500 rows.");
        sources.push({
          page,
          text: raw,
          unmatched: parsed.unmatched.length,
          truncated,
        });
      }
      setRows(candidates);
      setPages(sources);
      setMessage(
        candidates.length +
          " candidate rows. Check source pages for omitted or unclear rows.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to read.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bulk-catalogue">
      <p className="management-hint">
        Review local PDF rows before queuing drafts. No PDF or prices are sent.
      </p>
      <div className="task">
        {!initialFile && (
          <label>
            Bulk PDF source
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={busy}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPageCount(0);
                setFirst("1");
                setLast("");
                resetPreview();
              }}
            />
          </label>
        )}
        <label>
          First page
          <input
            type="number"
            min={1}
            value={first}
            disabled={busy}
            onChange={(event) => setFirst(event.target.value)}
          />
        </label>
        <label>
          Last page (blank reads up to 20 pages)
          <input
            type="number"
            min={1}
            value={last}
            disabled={busy}
            onChange={(event) => setLast(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="button primary"
          disabled={!file || busy}
          onClick={() => void read()}
        >
          Read PDF pages
        </button>
      </div>
      {pageCount > 0 && (
        <p>
          PDF contains {pageCount} pages. Review in batches of up to 20 pages.
        </p>
      )}
      {pages.length > 0 && (
        <>
          <p className="management-hint">
            Check the four price columns and all omitted source lines.
          </p>
          {pages.map((source) => (
            <details key={source.page} className="workspace-panel">
              <summary>
                Page {source.page}: {source.unmatched} unmatched lines
                {source.truncated ? " · Text limit reached" : ""}
              </summary>
              <pre className="bulk-source">{source.text}</pre>
            </details>
          ))}
        </>
      )}
      {rows.length > 0 && (
        <form
          className="bulk-review"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !confirmed || !file) return;
            const values = new FormData(event.currentTarget);
            const get = (key: string) => String(values.get(key) ?? "").trim();
            const details = {
              manufacturer: get("bulk_manufacturer"),
              source_owner: get("bulk_owner"),
              document_reference: file.name,
              permission_scope: get("bulk_permission"),
            };
            setBusy(true);
            try {
              const payload = draftRows(
                rows,
                details,
                manufacturers,
                categories,
              );
              if (
                payload.some((row) =>
                  sentNumbers.includes(
                    normalizePartNumber(row.original_part_number),
                  ),
                )
              )
                throw Error("A selected marking is already queued here.");
              await send("/api/v1/catalogue/import", { rows: payload }, org);
              setQueued((current) => [
                ...current,
                ...rows.filter((row) => row.selected).map((row) => row.id),
              ]);
              setSentNumbers((current) => [
                ...current,
                ...payload.map((row) =>
                  normalizePartNumber(row.original_part_number),
                ),
              ]);
              setRows((current) =>
                current.map((row) => ({ ...row, selected: false })),
              );
              setConfirmed(false);
              setMessage("Queued " + payload.length + " rows for processing.");
              router.refresh();
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "Failed.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="task">
            <label>
              Manufacturer
              <select
                name="bulk_manufacturer"
                aria-label="Manufacturer"
                required
                disabled={busy}
                onChange={() => setConfirmed(false)}
              >
                <option value="">Select registered manufacturer</option>
                {manufacturers.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label>
              Source owner
              <input
                name="bulk_owner"
                required
                maxLength={500}
                disabled={busy}
                onChange={() => setConfirmed(false)}
              />
            </label>
            <label>
              Permission scope
              <input
                name="bulk_permission"
                required
                maxLength={1200}
                disabled={busy}
                onChange={() => setConfirmed(false)}
              />
            </label>
            <label>
              Review page
              <select
                value={visiblePage}
                onChange={(event) => setVisiblePage(event.target.value)}
              >
                <option value="">All extracted pages</option>
                {pages.map((source) => (
                  <option key={source.page}>{source.page}</option>
                ))}
              </select>
            </label>
          </div>
          <p>
            {rows.length} candidates · {selected} selected · {queued.length}{" "}
            queued (max 250 per submission)
          </p>
          <p className="management-hint">
            Resolve repeated markings before publication.
          </p>
          <div className="actions">
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                setRows((current) => {
                  let count = 0;
                  return current.map((row) => {
                    const number = normalizePartNumber(row.number);
                    const eligible =
                      count < 250 &&
                      !queued.includes(row.id) &&
                      !sentNumbers.includes(number) &&
                      !duplicates.has(number) &&
                      completeRow(row, categories);
                    if (eligible) count++;
                    return { ...row, selected: eligible };
                  });
                });
                setConfirmed(false);
              }}
            >
              Select complete unique rows
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                setRows((current) =>
                  current.map((row) => ({ ...row, selected: false })),
                );
                setConfirmed(false);
              }}
            >
              Clear selection
            </button>
          </div>
          <div
            className="bulk-table-wrap"
            role="region"
            aria-label="Scrollable catalogue review"
            tabIndex={0}
          >
            <table className="bulk-table">
              <caption>Review suggested catalogue rows</caption>
              <thead>
                <tr>
                  <th>Queue</th>
                  <th>Page</th>
                  <th>Part number</th>
                  <th>Product name</th>
                  <th>Category</th>
                  {priceLabels.map((label, index) => (
                    <th key={index}>
                      <label>
                        Price {index + 1}
                        <select
                          value={label}
                          disabled={busy}
                          onChange={(event) => {
                            const next = event.target.value;
                            setPriceLabels((current) =>
                              current.map((value, i) =>
                                i === index
                                  ? next
                                  : value === next
                                    ? ""
                                    : value,
                              ),
                            );
                            setConfirmed(false);
                          }}
                        >
                          <option value="">Unmapped</option>
                          {priceKinds.map((kind) => (
                            <option key={kind}>{kind}</option>
                          ))}
                        </select>
                      </label>
                    </th>
                  ))}
                  <th>Review status</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter(
                    (row) => !visiblePage || String(row.page) === visiblePage,
                  )
                  .map((row) => {
                    const done = queued.includes(row.id);
                    const disabled = busy || done;
                    const number = normalizePartNumber(row.number);
                    const repeated = duplicates.has(number);
                    const complete = completeRow(row, categories);
                    return (
                      <tr key={row.id} title={row.source}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={"Queue row " + row.id}
                            checked={row.selected}
                            disabled={disabled}
                            onChange={(event) =>
                              edit(row.id, { selected: event.target.checked })
                            }
                          />
                        </td>
                        <td>{row.page}</td>
                        <td>
                          <input
                            aria-label={"Part number " + row.id}
                            value={row.number}
                            maxLength={160}
                            disabled={disabled}
                            onChange={(event) =>
                              edit(row.id, { number: event.target.value })
                            }
                          />
                        </td>
                        <td>
                          <input
                            aria-label={"Product name " + row.id}
                            value={row.name}
                            maxLength={160}
                            disabled={disabled}
                            onChange={(event) =>
                              edit(row.id, { name: event.target.value })
                            }
                          />
                        </td>
                        <td>
                          <select
                            aria-label={"Category " + row.id}
                            value={row.category}
                            disabled={disabled}
                            onChange={(event) =>
                              edit(row.id, { category: event.target.value })
                            }
                          >
                            <option value="">Select category</option>
                            {categories.map((name) => (
                              <option key={name}>{name}</option>
                            ))}
                          </select>
                        </td>
                        {row.prices.map((price, index) => (
                          <td key={index}>{price}</td>
                        ))}
                        <td>
                          {done
                            ? "Queued"
                            : repeated
                              ? "Repeated marking"
                              : complete
                                ? "Check source"
                                : "Needs details"}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <p className="management-hint">
            Map source headings. Prices stay on this device.
          </p>
          <label className="bulk-confirm">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            I checked all selected rows and their source permissions.
          </label>
          <button
            className="button primary"
            disabled={busy || !confirmed || !selected || selected > 250}
          >
            Queue selected draft rows
          </button>
        </form>
      )}
      {pages.length > 0 &&
        pages[pages.length - 1].page < pageCount && (
          <button
            type="button"
            className="button secondary"
            disabled={busy || rows.some((row) => row.selected)}
            onClick={() => {
              const next = pages[pages.length - 1].page + 1;
              if (
                !window.confirm(
                  "Finish reviewing this batch? Unqueued rows will be discarded.",
                )
              )
                return;
              setRows([]);
              setPages([]);
              setQueued([]);
              setConfirmed(false);
              setVisiblePage("");
              setPriceLabels(["", "", "", ""]);
              setMessage("");
              setFirst(String(next));
              setLast(String(Math.min(pageCount, next + 19)));
            }}
          >
            Prepare next page batch
          </button>
        )}
      <output aria-live="polite">{message}</output>
    </div>
  );
}
