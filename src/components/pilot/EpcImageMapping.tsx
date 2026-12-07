"use client";

import { useState, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const [image, setImage] = useState("");
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [selected, setSelected] = useState(0);
  const [marker, setMarker] = useState(0);
  const [mode, setMode] = useState<"marker" | "region">("marker");
  const [corner, setCorner] = useState<Point | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [zoom, setZoom] = useState(100);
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

  function place(event: MouseEvent<HTMLButtonElement>) {
    if (busy || event.detail === 0 || !mapped) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)) * 100) / 100;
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
        old.map((m, i) => i === selected ? { ...m, region: region.data } : m),
      );
      setMessage("Region mapped. Review before saving.");
      return;
    }
    setMappings((old) =>
      old.map((m, i) =>
        i === selected
          ? { ...m, points: m.points.map((v, j) => j === marker ? p : v) }
          : m,
      ),
    );
    if (marker + 1 < mapped.points.length) setMarker(marker + 1);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !image || done !== total) return;
    const fields = new FormData(event.currentTarget);
    if (!window.confirm("Replace the diagram and withdraw its customer release?")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/v1/workspace/epc", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-organization": org,
        },
        body: JSON.stringify({
          operation: "replace-image",
          id,
          revision,
          image: image.split(",")[1],
          source: fields.get("source"),
          rights: fields.get("rights"),
          confirmPrivate: fields.get("confirm") === "on",
          confirmation: fields.get("confirmation"),
          mappings,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error ?? "Replacement failed");
      setMessage("Diagram replaced privately. Review before releasing.");
      setImage("");
      setMappings([]);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Replacement failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="task" onSubmit={save}>
      <p>
        Upload an independently created or authorized illustration. Existing part
        identities and quantities are preserved. Every marker must be placed on
        the new image. Optional component regions are separate from markers.
      </p>
      <fieldset disabled={busy}>
        <label>
          Replacement PNG, JPEG or WebP (up to 350 KB)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            required
            onChange={(event) => {
              setImage("");
              setMappings([]);
              const file = event.target.files?.[0];
              if (!file || file.size > 350000) {
                setMessage("Choose an upright image under 350 KB.");
                return;
              }
              const reader = new FileReader();
              reader.onload = () => {
                setImage(String(reader.result));
                resetMapping();
                setMessage("");
              };
              reader.readAsDataURL(file);
            }}
          />
        </label>
        {image && mapped && (
          <>
            <p>{done} of {total} markers placed · {mappings.filter((m) => m.region).length} regions mapped</p>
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
              <button type="button" className="button secondary" disabled={selected === 0} onClick={() => { setSelected(selected - 1); setMarker(0); setCorner(null); }}>Previous component</button>
              <button type="button" className="button secondary" disabled={selected + 1 === items.length} onClick={() => { setSelected(selected + 1); setMarker(0); setCorner(null); }}>Next component</button>
              <button type="button" className="button secondary" onClick={() => setZoom(Math.max(100, zoom - 25))}>Zoom out</button>
              <button type="button" className="button secondary" onClick={() => setZoom(Math.min(300, zoom + 25))}>Zoom in</button>
            </div>
            <label>
              Mapping mode
              <select value={mode} onChange={(event) => { setMode(event.target.value === "region" ? "region" : "marker"); setCorner(null); }}>
                <option value="marker">Place numbered marker</option>
                <option value="region">Map actual component region</option>
              </select>
            </label>
            {mode === "marker" ? (
              <label>
                Marker to place
                <select value={marker} onChange={(event) => setMarker(Number(event.target.value))}>
                  {mapped.points.map((p, index) => (
                    <option key={index} value={index}>Marker {index + 1} {p ? "(placed)" : "(unplaced)"}</option>
                  ))}
                </select>
              </label>
            ) : (
              <p>{corner ? "Click the opposite corner of the component." : "Click the first corner of the actual component."}</p>
            )}
            <div className="epc-viewport">
              <div className="epc-stage" style={{ width: zoom + "%" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Replacement diagram preview" />
                <button type="button" className="epc-position" aria-label="Map position on replacement image" onClick={place} />
                {mapped.region && (
                  <span className="epc-region" style={{ left: mapped.region.x + "%", top: mapped.region.y + "%", width: mapped.region.width + "%", height: mapped.region.height + "%" }} />
                )}
                {mapped.points.map((p, index) => p && (
                  <span key={index} className="epc-marker active" style={{ left: p.x + "%", top: p.y + "%", pointerEvents: "none" }}>{mapped.item}</span>
                ))}
              </div>
            </div>
            <button type="button" className="button secondary" onClick={() => { setCorner(null); setMappings((old) => old.map((m, i) => i === selected ? { ...m, region: undefined } : m)); }}>Clear selected region</button>
          </>
        )}
        <label>Replacement source attribution<input name="source" maxLength={1200} required /></label>
        <label>Replacement usage rights<input name="rights" maxLength={1200} required /></label>
        <label><input type="checkbox" name="confirm" required /> I have reviewed all positions and confirmed authorized private use.</label>
        <label>Type REPLACE to confirm withdrawal and replacement<input name="confirmation" required pattern="REPLACE" /></label>
        <button className="button primary" disabled={busy || !image || done !== total}>Save replacement privately</button>
      </fieldset>
      <output role="status">{message}</output>
    </form>
  );
}
