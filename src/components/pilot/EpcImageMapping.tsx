"use client";

import { useState, type FormEvent, type MouseEvent } from "react";
import { epcRegion, type EpcItem } from "@/modules/epc/schema";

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
}: {
  org: string;
  id: string;
  revision: string;
  items: EpcItem[];
}) {
  const [image, setImage] = useState("");
  const [mappings, setMappings] = useState<Mapping[]>([]);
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
      if (cropped.length > 13333360)
        throw Error(
          "Trimmed image exceeds 10 MB. Export a smaller source.",
        );
      setImage(cropped);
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
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !image || done !== total) return;
    const fields = new FormData(event.currentTarget);
    if (
      !window.confirm("Replace the diagram and withdraw its customer release?")
    )
      return;
    setBusy(true);
    try {
      const body = JSON.stringify({
        operation: "replace-image",
        id,
        revision,
        image: image.split(",")[1],
        source: fields.get("source"),
        rights: fields.get("rights"),
        confirmPrivate: fields.get("confirm") === "on",
        confirmation: fields.get("confirmation"),
        mappings,
      });
      if (new TextEncoder().encode(body).length > 14500000)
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
      setMessage("Diagram replaced privately. Review before releasing.");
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
        part identities and quantities are preserved. Every marker must be
        placed on the new image. Optional component regions are separate from
        markers.
      </p>
      <fieldset disabled={busy} className="min-w-0">
        <label>
          Replacement PNG, JPEG or WebP (up to 10 MB; 4096 pixels per side)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            required
            onChange={(event) => {
              setImage("");
              setMappings([]);
              const file = event.target.files?.[0];
              if (!file || file.size > 10000000) {
                setMessage("Choose an upright PNG, JPEG or WebP up to 10 MB.");
                return;
              }
              const reader = new FileReader();
              reader.onload = () => {
                setImage(String(reader.result));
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
                    {i.item} · {i.name} · {i.number}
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
          <input name="source" maxLength={1200} required />
        </label>
        <label>
          Replacement usage rights
          <input name="rights" maxLength={1200} required />
        </label>
        <label>
          <input type="checkbox" name="confirm" required /> I have reviewed all
          positions and confirmed authorized private use.
        </label>
        <label>
          Type REPLACE to confirm withdrawal and replacement
          <input name="confirmation" required pattern="REPLACE" />
        </label>
        <button
          className="button primary"
          disabled={busy || !image || done !== total}
        >
          {busy ? "Processing image…" : "Save replacement privately"}
        </button>
      </fieldset>
      <output role="status">{message}</output>
    </form>
  );
}
