"use client";

import { useState, type FormEvent, type MouseEvent } from "react";
import {
  epcRegion,
  type EpcDraftData,
  type EpcItem,
} from "@/modules/epc/schema";

type Point = EpcItem["points"][number];
type Mapping = {
  item: string;
  points: (Point | null)[];
  region?: EpcItem["region"];
};

export function EpcImageMapping({
  org,
  id,
  revision,
  items,
  draft,
}: {
  org: string;
  id: string;
  revision: string;
  items: EpcItem[];
  draft: (EpcDraftData & { image: string }) | null;
}) {
  const [image, setImage] = useState(draft?.image ?? "");
  const [imageChanged, setImageChanged] = useState(false);
  const [mappings, setMappings] = useState<Mapping[]>(draft?.mappings ?? []);
  const [advance, setAdvance] = useState(true);
  const [suggestions, setSuggestions] = useState<Record<string, Point>>({});
  const [selected, setSelected] = useState(0);
  const [marker, setMarker] = useState(0);
  const [mode, setMode] = useState<"marker" | "region">("marker");
  const [corner, setCorner] = useState<Point | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [zoom, setZoom] = useState(100);
  const [trim, setTrim] = useState({ left: 0, top: 0, right: 0, bottom: 0 });
  const total = items.reduce((n, i) => n + i.points.length, 0);
  const done = mappings.reduce(
    (n, i) => n + i.points.filter(Boolean).length,
    0,
  );
  const mapped = mappings[selected];

  function resetMapping() {
    setSuggestions({});
    setMappings(
      items.map((i) => ({
        item: i.item,
        points: i.points.map(() => null),
      })),
    );
    setSelected(0);
    setMarker(0);
    setCorner(null);
    setMode("marker");
  }

  async function trimImage() {
    if (!image || busy) return;
    if (done || mappings.some((m) => m.region)) {
      if (
        !window.confirm(
          "Trimming resets all marker and region mappings. Continue?",
        )
      )
        return;
    }
    if (
      Object.values(trim).some((n) => !Number.isFinite(n) || n < 0 || n > 90) ||
      trim.left + trim.right >= 95 ||
      trim.top + trim.bottom >= 95
    ) {
      setMessage("Choose valid margins leaving at least 5% of the image.");
      return;
    }
    setBusy(true);
    try {
      const img = new Image();
      img.src = image;
      await img.decode();
      if (img.naturalWidth * img.naturalHeight > 16777216)
        throw Error("Image exceeds 16.7 megapixels.");
      const x = Math.floor((img.naturalWidth * trim.left) / 100);
      const y = Math.floor((img.naturalHeight * trim.top) / 100);
      const width = Math.floor(
        (img.naturalWidth * (100 - trim.left - trim.right)) / 100,
      );
      const height = Math.floor(
        (img.naturalHeight * (100 - trim.top - trim.bottom)) / 100,
      );
      if (!width || !height) throw Error("Crop is too small.");
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Image processing unavailable.");
      ctx.drawImage(img, x, y, width, height, 0, 0, width, height);
      const cropped = canvas.toDataURL("image/webp", 0.94);
      if (cropped.length > 6666691)
        throw Error("Trimmed image exceeds 5 MB. Export a smaller source.");
      setImage(cropped);
      setImageChanged(true);
      resetMapping();
      setTrim({ left: 0, top: 0, right: 0, bottom: 0 });
      setMessage("Margins trimmed. Place all markers on the new image.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to trim image.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function detectMarkers() {
    if (!image || busy) return;
    setBusy(true);
    setMessage("Reading diagram labels locally…");
    setSuggestions({});
    try {
      const { readMarkerSuggestions } =
        await import("@/modules/epc/read-markers");
      const result = await readMarkerSuggestions(
        image,
        items.filter((i) => i.points.length === 1).map((i) => i.item),
      );
      setSuggestions(result);
      setMessage(
        Object.keys(result).length +
          " possible marker labels. Review each before accepting.",
      );
    } catch {
      setMessage(
        "Automatic detection unavailable. You can continue manual mapping.",
      );
    } finally {
      setBusy(false);
    }
  }

  function acceptSuggestion() {
    if (!mapped || !suggestions[mapped.item] || mapped.points[marker]) return;
    const p = suggestions[mapped.item];
    setMappings((old) =>
      old.map((m, i) =>
        i === selected
          ? { ...m, points: m.points.map((v, j) => (j === marker ? p : v)) }
          : m,
      ),
    );
    if (advance && selected + 1 < items.length) {
      setSelected(selected + 1);
      setMarker(0);
      setCorner(null);
    }
  }

  function place(event: MouseEvent<HTMLButtonElement>) {
    if (busy || event.detail === 0 || !mapped) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (n: number) =>
      Math.round(Math.max(0, Math.min(100, n)) * 100) / 100;
    const p = {
      x: clamp(((event.clientX - rect.left) / rect.width) * 100),
      y: clamp(((event.clientY - rect.top) / rect.height) * 100),
    };
    if (mode === "region") {
      if (!corner) {
        setCorner(p);
        return;
      }
      const region = epcRegion.safeParse({
        x: Math.min(corner.x, p.x),
        y: Math.min(corner.y, p.y),
        width: Math.round(Math.abs(corner.x - p.x) * 100) / 100,
        height: Math.round(Math.abs(corner.y - p.y) * 100) / 100,
      });
      setCorner(null);
      if (!region.success) {
        setMessage("Choose two different corners inside the image.");
        return;
      }
      setMappings((old) =>
        old.map((m, i) => (i === selected ? { ...m, region: region.data } : m)),
      );
      setMessage("Region mapped. Review before saving.");
      return;
    }
    setMappings((old) =>
      old.map((m, i) =>
        i === selected
          ? { ...m, points: m.points.map((v, j) => (j === marker ? p : v)) }
          : m,
      ),
    );
    if (marker + 1 < mapped.points.length) setMarker(marker + 1);
    else if (advance && selected + 1 < items.length) {
      setSelected(selected + 1);
      setMarker(0);
      setCorner(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !image) return;
    const finish =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "finish";
    if (finish && done !== total) {
      setMessage("Place every marker before completing the replacement.");
      return;
    }
    const fields = new FormData(event.currentTarget);
    if (
      !window.confirm(
        finish
          ? "Complete the reviewed replacement privately?"
          : "Save your private draft and withdraw any customer release?",
      )
    )
      return;
    setBusy(true);
    try {
      const body = JSON.stringify({
        operation: finish
          ? "finish-replacement-draft"
          : "save-replacement-draft",
        id,
        revision,
        ...(imageChanged ? { image: image.split(",")[1] } : {}),
        source: fields.get("source"),
        rights: fields.get("rights"),
        confirmPrivate: fields.get("confirm") === "on",
        confirmation: fields.get("confirmation"),
        reviewed: fields.get("reviewed") === "on",
        mappings,
      });
      if (new TextEncoder().encode(body).length > 7600000)
        throw Error(
          "Image and mapping package exceeds the request limit. Compress your image and remap.",
        );
      const response = await fetch("/api/epc/image", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-organization": org,
        },
        body,
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error ?? "Replacement failed");
      setMessage(
        finish
          ? "Diagram replaced privately. Review before releasing."
          : "Private draft saved. Resume mapping from this assembly.",
      );
      setImage("");
      setMappings([]);
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Replacement failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="task" onSubmit={save}>
      <p>
        Upload an independently created or authorized illustration. Existing
        part identities and quantities are preserved. Save your private draft at
        any stage. Complete and review every marker before customer release.
      </p>
      <fieldset disabled={busy} className="min-w-0">
        <label>
          Replacement PNG, JPEG or WebP (up to 5 MB; 4096 pixels per side)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            required={!image}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              if (file.size > 5000000) {
                setMessage("Choose an upright PNG, JPEG or WebP up to 5 MB.");
                return;
              }
              if (
                image &&
                !window.confirm(
                  "Choose a new image and reset the current marker mapping?",
                )
              )
                return;
              const reader = new FileReader();
              reader.onload = () => {
                setImage(String(reader.result));
                setImageChanged(true);
                resetMapping();
                setTrim({ left: 0, top: 0, right: 0, bottom: 0 });
                setMessage("");
              };
              reader.onerror = () =>
                setMessage("Unable to read the selected image.");
              reader.readAsDataURL(file);
            }}
          />
        </label>
        {draft && (
          <p>
            Saved private draft loaded. Continue from your previous mapping.
          </p>
        )}
        {image && mapped && (
          <>
            <details>
              <summary>Trim image margins (optional)</summary>
              <p>Enter percentages to remove before mapping the components.</p>
              {(["left", "top", "right", "bottom"] as const).map((side) => (
                <label key={side}>
                  {side} margin (%)
                  <input
                    type="number"
                    min={0}
                    max={90}
                    step={0.5}
                    value={trim[side]}
                    onChange={(event) =>
                      setTrim((old) => ({
                        ...old,
                        [side]: Number(event.target.value),
                      }))
                    }
                  />
                </label>
              ))}
              <button
                type="button"
                className="button secondary"
                onClick={() => void trimImage()}
              >
                Trim margins
              </button>
            </details>
            <p>
              {done} of {total} markers placed ·{" "}
              {mappings.filter((m) => m.region).length} regions mapped
            </p>
            <label>
              <input
                type="checkbox"
                checked={advance}
                onChange={(event) => setAdvance(event.target.checked)}
              />{" "}
              Automatically advance to the next component
            </label>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => void detectMarkers()}
              >
                Suggest numbered markers (OCR)
              </button>
              {mapped && suggestions[mapped.item] && !mapped.points[marker] && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={acceptSuggestion}
                >
                  Accept selected label position
                </button>
              )}
            </div>
            <p>
              OCR suggestions mark detected label locations, not exact component
              geometry. Check each against the illustration before accepting.
            </p>
            <label>
              Component to map
              <select
                value={selected}
                onChange={(event) => {
                  setSelected(Number(event.target.value));
                  setMarker(0);
                  setCorner(null);
                }}
              >
                {items.map((i, index) => (
                  <option key={i.item} value={index}>
                    {i.item} · {i.name} · {i.number} ·{" "}
                    {mappings[index]?.points.every(Boolean)
                      ? "Mapped"
                      : "Pending"}
                  </option>
                ))}
              </select>
            </label>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                disabled={selected === 0}
                onClick={() => {
                  setSelected(selected - 1);
                  setMarker(0);
                  setCorner(null);
                }}
              >
                Previous component
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={selected + 1 === items.length}
                onClick={() => {
                  setSelected(selected + 1);
                  setMarker(0);
                  setCorner(null);
                }}
              >
                Next component
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setZoom(Math.max(100, zoom - 25))}
              >
                Zoom out
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setZoom(Math.min(300, zoom + 25))}
              >
                Zoom in
              </button>
            </div>
            <label>
              Mapping mode
              <select
                value={mode}
                onChange={(event) => {
                  setMode(
                    event.target.value === "region" ? "region" : "marker",
                  );
                  setCorner(null);
                }}
              >
                <option value="marker">Place numbered marker</option>
                <option value="region">Map actual component region</option>
              </select>
            </label>
            {mode === "marker" ? (
              <label>
                Marker to place
                <select
                  value={marker}
                  onChange={(event) => setMarker(Number(event.target.value))}
                >
                  {mapped.points.map((p, index) => (
                    <option key={index} value={index}>
                      Marker {index + 1} {p ? "(placed)" : "(unplaced)"}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>
                {corner
                  ? "Click the opposite corner of the component."
                  : "Click the first corner of the actual component."}
              </p>
            )}
            <div className="epc-viewport">
              <div className="epc-stage" style={{ width: zoom + "%" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Replacement diagram preview" />
                <button
                  type="button"
                  className="epc-position"
                  aria-label="Map position on replacement image"
                  onClick={place}
                />
                {suggestions[mapped.item] && !mapped.points[marker] && (
                  <span
                    className="epc-marker"
                    style={{
                      left: suggestions[mapped.item].x + "%",
                      top: suggestions[mapped.item].y + "%",
                      pointerEvents: "none",
                    }}
                  >
                    ?
                  </span>
                )}
                {mapped.region && (
                  <span
                    className="epc-region"
                    style={{
                      left: mapped.region.x + "%",
                      top: mapped.region.y + "%",
                      width: mapped.region.width + "%",
                      height: mapped.region.height + "%",
                    }}
                  />
                )}
                {mapped.points.map(
                  (p, index) =>
                    p && (
                      <span
                        key={index}
                        className="epc-marker active"
                        style={{
                          left: p.x + "%",
                          top: p.y + "%",
                          pointerEvents: "none",
                        }}
                      >
                        {mapped.item}
                      </span>
                    ),
                )}
              </div>
            </div>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setCorner(null);
                setMappings((old) =>
                  old.map((m, i) =>
                    i === selected ? { ...m, region: undefined } : m,
                  ),
                );
              }}
            >
              Clear selected region
            </button>
          </>
        )}
        <label>
          Replacement source attribution
          <input
            name="source"
            defaultValue={draft?.source}
            maxLength={1200}
            required
          />
        </label>
        <label>
          Replacement usage rights
          <input
            name="rights"
            defaultValue={draft?.rights}
            maxLength={1200}
            required
          />
        </label>
        <label>
          <input type="checkbox" name="confirm" required /> I confirm authorized
          private use.
        </label>
        <label>
          Type REPLACE to confirm withdrawal and replacement
          <input name="confirmation" required pattern="REPLACE" />
        </label>
        <button
          className="button primary"
          type="submit"
          value="draft"
          disabled={busy || !image}
        >
          {busy ? "Saving…" : "Save private draft"}
        </button>
        <label>
          <input type="checkbox" name="reviewed" /> I reviewed all marker
          positions for the completed replacement.
        </label>
        <button
          className="button secondary"
          type="submit"
          value="finish"
          disabled={busy || !image || done !== total}
        >
          Complete replacement privately
        </button>
        {done !== total && (
          <p>{total - done} marker positions remain before completion.</p>
        )}
      </fieldset>
      <output role="status">{message}</output>
    </form>
  );
}
