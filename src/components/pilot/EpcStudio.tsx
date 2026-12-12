"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  epcItems,
  type EpcItem,
  type EpcLink,
  type EpcMedia,
} from "@/modules/epc/schema";
import { PhotoDashboard } from "./PhotoDashboard";
import { EpcPartImages } from "./EpcPartImages";
import { ComponentCrop, EpcCropEditor } from "./EpcCropEditor";

type Assembly = {
  id: string;
  title: string;
  revision: string;
  imageSha256: string;
  source: string;
  rights: string;
  archived: boolean;
  published: boolean;
  image: string;
  items: EpcItem[];
  manufacturerId: string;
  categories: { id: string; name: string }[];
  links: {
    item: string;
    part: EpcLink | null;
    ambiguous: boolean;
    identityConflict: boolean;
    media: EpcMedia[];
    photoReviewers: { id: string; name: string }[] | null;
    canUpload: boolean;
  }[];
};

async function command(org: string, payload: object) {
  const r = await fetch("/api/v1/workspace/epc", {
    method: "POST",
    headers: { "content-type": "application/json", "x-organization": org },
    body: JSON.stringify(payload),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

export function EpcUpload({
  org,
  manufacturers,
}: {
  org: string;
  manufacturers: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const file = f.get("package") as File;
      if (!file?.size || file.size > 490000)
        throw new Error("Choose a JSON EPC package under 490 KB");
      const data: unknown = JSON.parse(await file.text());
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw new Error("Choose a valid EPC JSON object");
      const result = await command(org, {
        ...data,
        operation: "import",
        manufacturer: f.get("manufacturer"),
        confirmPrivate: f.get("confirm") === "on",
      });
      router.push("/admin/epc/?org=" + org + "&assembly=" + result.id);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="task" onSubmit={upload}>
      <label>
        Manufacturer
        <select required name="manufacturer">
          <option value="">Select manufacturer</option>
          {manufacturers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        EPC diagram and component package (JSON)
        <input
          required
          type="file"
          name="package"
          accept=".json,application/json"
        />
      </label>
      <label>
        <input required type="checkbox" name="confirm" /> I confirm that private
        evaluation of this diagram and its source data is permitted.
      </label>
      <button className="button primary" disabled={busy}>
        {busy ? "Importing…" : "Import private assembly"}
      </button>
      <output role="status">{message}</output>
    </form>
  );
}

export function EpcViewer({
  org,
  assembly,
}: {
  org: string;
  assembly: Assembly;
}) {
  const router = useRouter();
  const [items, setItems] = useState(assembly.items);
  const [selection, setSelection] = useState(assembly.items[0].item);
  const [point, setPoint] = useState(0);
  const [q, setQ] = useState("");
  const [wearOnly, setWearOnly] = useState(false);
  const [mapping, setMapping] = useState("all");
  const [markers, setMarkers] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [editing, setEditing] = useState(false);
  const [cropEditing, setCropEditing] = useState(false);
  const [aspect, setAspect] = useState(1);
  const [advance, setAdvance] = useState(false);
  const [placed, setPlaced] = useState<string[]>([]);
  const [savedItems, setSavedItems] = useState(assembly.items);
  const [loadedRevision, setLoadedRevision] = useState(assembly.revision);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pick, setPick] = useState<string[]>([]);
  // Reconcile refreshed server data without remounting the inspector or
  // losing its save acknowledgement and selected component.
  if (loadedRevision !== assembly.revision) {
    setLoadedRevision(assembly.revision);
    setItems(assembly.items);
    setSavedItems(assembly.items);
    if (editing || cropEditing)
      setMessage("Assembly changed. Review the latest saved mapping.");
    setEditing(false);
    setCropEditing(false);
    setPlaced([]);
  }
  const selected = items.find((i) => i.item === selection) ?? items[0];
  const link = assembly.links.find((l) => l.item === selected.item);
  const part = link?.part;
  const linksByItem = new Map(assembly.links.map((l) => [l.item, l]));
  const visible = items.filter(
    (i) =>
      (!wearOnly || i.wear) &&
      (mapping === "all" ||
        (mapping === "matched"
          ? assembly.links.some((l) => l.item === i.item && l.part)
          : assembly.links.some((l) => l.item === i.item && !l.part))) &&
      [i.item, i.number, i.name].some((s) =>
        s.toLowerCase().includes(q.trim().toLowerCase()),
      ),
  );
  const select = (id: string) => {
    setSelection(id);
    setPoint(0);
  };
  async function save(operation: "edit" | "archive" | "restore") {
    setBusy(true);
    setMessage("");
    try {
      await command(org, {
        operation,
        id: assembly.id,
        ...(operation === "edit" ? { items: epcItems.parse(items) } : {}),
      });
      if (operation === "edit") setSavedItems(items);
      setPlaced([]);
      setEditing(false);
      setMessage("Saved.");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="workspace-panel epc-panel">
      <h2>{assembly.title}</h2>
      <p>
        Super Admin preview ·{" "}
        {assembly.archived
          ? "Archived"
          : assembly.published
            ? "Customer release"
            : "Draft assembly"}
      </p>
      <p>Source: {assembly.source}</p>
      <p>Usage: {assembly.rights}</p>
      {!editing && !cropEditing && !assembly.archived && (
        <PhotoDashboard
          org={org}
          inspect={(ref) => {
            select(ref);
            document.getElementById("photo-inspector")?.focus();
          }}
          rows={items.map((i) => {
            const link = linksByItem.get(i.item);
            return {
              item: i.item,
              name: i.name,
              number: i.number,
              id: link?.part?.id,
              blocked: Boolean(link?.identityConflict || link?.ambiguous),
              canUpload: Boolean(link?.canUpload),
              media: link?.media ?? [],
            };
          })}
        />
      )}
      <div className="actions flex-wrap">
        <button
          className="button secondary"
          aria-label="Zoom out"
          onClick={() => setZoom(Math.max(100, zoom - 25))}
        >
          −
        </button>
        <span>{zoom}%</span>
        <button
          className="button secondary"
          aria-label="Zoom in"
          onClick={() => setZoom(Math.min(250, zoom + 25))}
        >
          +
        </button>
        <button className="button secondary" onClick={() => setZoom(100)}>
          Reset zoom
        </button>
        <button
          className="button secondary"
          onClick={() => setMarkers(!markers)}
        >
          {markers ? "Hide markers" : "Show markers"}
        </button>
        {!assembly.archived && (
          <button
            className={"button " + (editing ? "secondary" : "primary")}
            disabled={busy || cropEditing}
            onClick={() => {
              if (editing) {
                setItems(savedItems);
                setPlaced([]);
                setPoint(0);
              }
              setEditing(!editing);
              setMarkers(true);
            }}
          >
            {editing ? "Cancel hotspot edits" : "Edit hotspots"}
          </button>
        )}
        {!assembly.archived && !assembly.published && (
          <button
            className="button primary"
            disabled={busy || editing || cropEditing}
            onClick={() => setCropEditing(true)}
          >
            Map component images
          </button>
        )}
      </div>
      {!editing && (
        <p>
          Select a numbered marker or a component below to inspect its master
          record. Use Edit hotspots only to correct marker positions. Use Map
          component images to crop the existing private illustration.
        </p>
      )}
      {editing && (
        <p>
          Choose a component and marker, then click the diagram to reposition
          it. Save changes when finished. Cancel discards unsaved positions.
        </p>
      )}
      {cropEditing && (
        <EpcCropEditor
          org={org}
          id={assembly.id}
          revision={assembly.revision}
          imageSha256={assembly.imageSha256}
          image={assembly.image}
          items={savedItems}
          initialItem={selected.item}
          onClose={() => setCropEditing(false)}
          onSaved={(changes) => {
            const next = savedItems.map((item) =>
              Object.hasOwn(changes, item.item)
                ? { ...item, region: changes[item.item] ?? undefined }
                : item,
            );
            setItems(next);
            setSavedItems(next);
            setCropEditing(false);
            setMessage("Saved component images. Marker positions unchanged.");
          }}
        />
      )}
      <div className="epc-layout">
        <div className="epc-viewport">
          <div className="epc-stage" style={{ width: zoom + "%" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={assembly.image}
              alt="Source exploded assembly diagram"
              draggable={false}
              onLoad={(event) => {
                const img = event.currentTarget;
                if (img.naturalHeight)
                  setAspect(img.naturalWidth / img.naturalHeight);
              }}
            />
            {editing && !assembly.archived && (
              <button
                type="button"
                className="epc-position"
                aria-label="Place selected marker"
                onClick={(e) => {
                  if (busy || e.detail === 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(
                    0,
                    Math.min(100, ((e.clientX - rect.left) / rect.width) * 100),
                  );
                  const y = Math.max(
                    0,
                    Math.min(100, ((e.clientY - rect.top) / rect.height) * 100),
                  );
                  setItems((old) =>
                    old.map((i) =>
                      i.item === selected.item
                        ? {
                            ...i,
                            points: i.points.map((p, index) =>
                              index === point ? { x, y } : p,
                            ),
                          }
                        : i,
                    ),
                  );
                  setPlaced((old) => [...new Set([...old, selected.item])]);
                  if (advance) {
                    const next = items[items.indexOf(selected) + 1];
                    if (next) select(next.item);
                  }
                }}
              />
            )}
            {markers &&
              visible.flatMap((i) =>
                i.points.map((p, index) => (
                  <button
                    type="button"
                    key={i.item + ":" + index}
                    aria-label={"Item " + i.item + ": " + i.name}
                    aria-pressed={selection === i.item}
                    className={
                      "epc-marker" +
                      (i.wear ? " wear" : "") +
                      (selection === i.item ? " active" : "")
                    }
                    style={{ left: p.x + "%", top: p.y + "%" }}
                    onClick={() => {
                      setSelection(i.item);
                      setPoint(index);
                    }}
                  >
                    {i.item}
                  </button>
                )),
              )}
          </div>
        </div>
        <aside className="epc-inspector" tabIndex={-1} id="photo-inspector">
          <p className="kicker">Selected component</p>
          <h3>
            Item {selected.item} · {selected.name}
          </h3>
          <p>Order number: {selected.number || "Not confirmed"}</p>
          <p>
            Quantity per set: {selected.quantity ?? "Unknown"} ·{" "}
            {selected.wear ? "Wear and tear (source)" : "Standard (source)"}
          </p>
          {selected.note && <p>{selected.note}</p>}
          {!editing && !cropEditing && !assembly.archived && (
            <EpcPartImages
              key={selected.item + ":" + (part?.id ?? "")}
              org={org}
              item={selected}
              part={part ?? null}
              media={link?.media ?? []}
              reviewers={link?.photoReviewers ?? null}
              canUpload={Boolean(link?.canUpload)}
              conflict={Boolean(link?.ambiguous || link?.identityConflict)}
              manufacturerId={assembly.manufacturerId}
              categories={assembly.categories}
              source={assembly.source}
            />
          )}
          {selected.region ? (
            <>
              <ComponentCrop
                image={assembly.image}
                region={selected.region}
                name={"Mapped component image: " + selected.name}
                aspect={aspect}
              />
              <p>Reviewed source region, not a separate product photograph.</p>
            </>
          ) : (
            <p>No mapped component image yet.</p>
          )}
          {part ? (
            <>
              <p>
                Linked master record: {part.name} · {part.category} ·{" "}
                {part.state}
              </p>
              <p>Source: {part.source}</p>
              {Object.entries(part.specifications).map(([k, v]) => (
                <p key={k}>
                  {k}: {v}
                </p>
              ))}
              <Link
                className="button secondary"
                href={"/admin/parts/?org=" + org + "&part=" + part.id}
              >
                Open master part details
              </Link>
            </>
          ) : (
            <p>
              {link?.ambiguous
                ? "Ambiguous reference: resolve duplicate master records."
                : "No exact master part match. No new part has been created."}
            </p>
          )}
          <button
            className="button secondary"
            onClick={() =>
              setPick((old) =>
                old.includes(selected.item)
                  ? old.filter((i) => i !== selected.item)
                  : [...old, selected.item],
              )
            }
          >
            {pick.includes(selected.item)
              ? "Remove from pick list"
              : "Add to pick list"}
          </button>
          {editing && !assembly.archived && (
            <div className="task">
              <label>
                <input
                  type="checkbox"
                  checked={advance}
                  onChange={(e) => setAdvance(e.target.checked)}
                />{" "}
                Advance to next component after placement
              </label>
              <p>{placed.length} components positioned this session</p>
              <label>
                Marker position
                <select
                  value={point}
                  onChange={(e) => setPoint(Number(e.target.value))}
                >
                  {selected.points.map((_, i) => (
                    <option key={i} value={i}>
                      Marker {i + 1}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                Current position: {selected.points[point]?.x.toFixed(1)}%,{" "}
                {selected.points[point]?.y.toFixed(1)}%
              </p>
              <div className="actions flex-wrap">
                {[
                  ["Left", -1, 0],
                  ["Right", 1, 0],
                  ["Up", 0, -1],
                  ["Down", 0, 1],
                ].map(([label, dx, dy]) => (
                  <button
                    key={label}
                    type="button"
                    className="button secondary"
                    disabled={busy}
                    onClick={() =>
                      setItems((old) =>
                        old.map((i) =>
                          i.item !== selected.item
                            ? i
                            : {
                                ...i,
                                points: i.points.map((p, index) =>
                                  index === point
                                    ? {
                                        x: Math.max(
                                          0,
                                          Math.min(100, p.x + Number(dx)),
                                        ),
                                        y: Math.max(
                                          0,
                                          Math.min(100, p.y + Number(dy)),
                                        ),
                                      }
                                    : p,
                                ),
                              },
                        ),
                      )
                    }
                  >
                    Nudge {label}
                  </button>
                ))}
              </div>
              <button
                className="button primary"
                disabled={busy}
                onClick={() => save("edit")}
              >
                Save hotspot positions
              </button>
            </div>
          )}
        </aside>
      </div>
      <h3>Find components in this assembly</h3>
      <div className="task">
        <label>
          Mapping status
          <select value={mapping} onChange={(e) => setMapping(e.target.value)}>
            <option value="all">All components</option>
            <option value="matched">Exact master matches</option>
            <option value="unresolved">Unmatched or ambiguous</option>
          </select>
        </label>
        <label>
          Search components
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Item, order number or name"
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={wearOnly}
            onChange={(e) => setWearOnly(e.target.checked)}
          />{" "}
          Wear and tear only
        </label>
      </div>
      <p>
        <button
          type="button"
          className="button secondary"
          disabled={editing || busy || cropEditing}
          onClick={() => router.refresh()}
        >
          Refresh master matches
        </button>{" "}
        {visible.length} component entries ·{" "}
        {assembly.links.filter((l) => l.part).length} exact matches · Pick list:{" "}
        {pick.length}
      </p>
      {!visible.length && (
        <p role="status">
          No matching components. Clear the search or filters.
        </p>
      )}
      <div className="epc-table">
        {visible.map((i) => (
          <button
            key={i.item}
            type="button"
            aria-pressed={selection === i.item}
            onClick={() => select(i.item)}
          >
            <strong>
              {i.item} · {i.name}
            </strong>
            <span>
              {i.number || "No confirmed number"} · Qty {i.quantity ?? "—"}
            </span>
            <span className="phase-m-pill">
              {linksByItem.get(i.item)?.ambiguous
                ? "Ambiguous"
                : linksByItem.get(i.item)?.part
                  ? "Exact match"
                  : "Unmatched"}
            </span>
          </button>
        ))}
      </div>
      {pick.length > 0 && (
        <section>
          <h3>Private pick list</h3>
          {items
            .filter((i) => pick.includes(i.item))
            .map((i) => (
              <p key={i.item}>
                {i.item} · {i.number || "Unconfirmed"} · {i.name}
              </p>
            ))}
          <p>Assembly quantities are not live stock or order quantities.</p>
        </section>
      )}
      <button
        className="button secondary"
        disabled={busy || editing || cropEditing}
        onClick={() => save(assembly.archived ? "restore" : "archive")}
      >
        {assembly.archived ? "Restore assembly" : "Archive assembly"}
      </button>
      <output role="status">{message}</output>
    </section>
  );
}
