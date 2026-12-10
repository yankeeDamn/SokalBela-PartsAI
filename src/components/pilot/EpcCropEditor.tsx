"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { epcRegion, type EpcItem } from "@/modules/epc/schema";
import { readCropPackage } from "@/modules/epc/crop-package";
import { readRegionSuggestions } from "@/modules/epc/read-regions";
import { send } from "./Forms";

type Region = NonNullable<EpcItem["region"]>;
type Regions = Record<string, Region | null>;

export function ComponentCrop({
  image,
  region,
  name,
  aspect = 1,
}: {
  image: string;
  region: Region;
  name: string;
  aspect?: number;
}) {
  return (
    <figure className="epc-component-focus">
      <svg
        role="img"
        aria-label={name}
        viewBox={`${region.x} ${region.y} ${region.width} ${region.height}`}
        preserveAspectRatio="none"
        style={{
          width: "100%",
          aspectRatio: (aspect * region.width) / region.height,
          maxHeight: 240,
        }}
      >
        <image
          href={image}
          width={100}
          height={100}
          preserveAspectRatio="none"
        />
      </svg>
    </figure>
  );
}

export function EpcCropEditor({
  org,
  id,
  revision,
  imageSha256,
  image,
  items,
  initialItem,
  onClose,
  onSaved,
}: {
  org: string;
  id: string;
  revision: string;
  imageSha256: string;
  image: string;
  items: EpcItem[];
  initialItem: string;
  onClose: () => void;
  onSaved: (changes: Regions) => void;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(initialItem);
  const [changes, setChanges] = useState<Regions>({});
  const [suggestions, setSuggestions] = useState<Record<string, Region>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [aspect, setAspect] = useState(1);
  const [mode, setMode] = useState<"dark" | "color" | "detail">("dark");
  const [corner, setCorner] = useState<{ x: number; y: number } | null>(null);
  const [coords, setCoords] = useState(["", "", "", ""]);
  const regionFor = (item: EpcItem) =>
    Object.hasOwn(changes, item.item) ? changes[item.item] : item.region;
  const current = items.find((item) => item.item === selected) ?? items[0];
  const region = regionFor(current);
  const pending = Object.keys(suggestions).filter((item) =>
    items.some((entry) => entry.item === item && !regionFor(entry)),
  );
  const stagedCount = items.filter((item) => regionFor(item)).length;

  function stage(item: string, value: Region | null) {
    setChanges((old) => ({ ...old, [item]: value }));
    setReviewed(false);
  }

  async function suggest() {
    setBusy(true);
    setMessage("");
    setSuggestions({});
    setNotes({});
    setChecked([]);
    try {
      // Each occurrence is a separate anchor; keep one candidate per
      // component reference, never infer a crop from the kit quantity.
      const anchors = items.flatMap((item, index) =>
        item.points.map((point, position) => ({
          item: index + ":" + position,
          point,
        })),
      );
      const detected = await readRegionSuggestions(image, anchors, mode);
      const next: Record<string, Region> = Object.create(null);
      items.forEach((item, index) => {
        if (regionFor(item)) return;
        const candidate = item.points
          .map((_, position) => detected[index + ":" + position])
          .find(Boolean);
        if (candidate && epcRegion.safeParse(candidate).success)
          next[item.item] = candidate;
      });
      setSuggestions(next);
      setMessage(
        Object.keys(next).length +
          " candidates found. Check each preview; map uncertain parts manually.",
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Detection failed");
    } finally {
      setBusy(false);
    }
  }

  function manual(value: Region) {
    const parsed = epcRegion.safeParse(value);
    if (!parsed.success) {
      setMessage(
        "Choose a region at least 0.5% wide and high inside the image.",
      );
      return;
    }
    stage(current.item, parsed.data);
    setCoords(
      [value.x, value.y, value.width, value.height].map((v) => String(v)),
    );
    setMessage("Region staged. Review the preview before saving.");
  }

  async function save() {
    if (!reviewed || !Object.keys(changes).length) return;
    setBusy(true);
    setMessage("");
    try {
      await send(
        "/api/v1/workspace/epc",
        {
          operation: "save-component-regions",
          id,
          revision,
          reviewed,
          regions: Object.entries(changes).map(([item, region]) => ({
            item,
            region,
          })),
        },
        org,
      );
      onSaved(changes);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
      setBusy(false);
    }
  }

  return (
    <section
      className="workspace-panel task"
      aria-label="Component image mapping"
    >
      <h3>Map component images</h3>
      <p>
        Use the saved illustration. Crop changes stay private and never move
        numbered markers. A source crop is not an approved product photograph.
      </p>
      <p>
        {stagedCount} of {items.length} component regions mapped or staged.
      </p>
      <label>
        Detection mode
        <select
          disabled={busy}
          value={mode}
          onChange={(event) =>
            setMode(event.target.value as "dark" | "color" | "detail")
          }
        >
          <option value="dark">Dark artwork</option>
          <option value="color">Colored artwork</option>
          <option value="detail">Small parts (detail scan)</option>
        </select>
      </label>
      <p>
        Try the detail scan for small nuts, washers and bushes. Printed labels
        and nearby artwork can still be mistaken for components. Review each
        candidate; existing saved regions will not be overwritten.
      </p>
      <button className="button secondary" disabled={busy} onClick={suggest}>
        Suggest missing component images
      </button>
      <label>
        Import prepared component crops (JSON)
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setBusy(true);
            try {
              if (file.size > 200000)
                throw Error("Crop package exceeds 200 KB");
              const result = readCropPackage(
                await file.text(),
                id,
                imageSha256,
                items.map((item) => ({
                  ...item,
                  region: regionFor(item) ?? undefined,
                })),
              );
              setSuggestions(result.suggestions);
              setNotes(result.notes);
              setChecked([]);
              setMessage(
                Object.keys(result.suggestions).length +
                  " imported candidates; " +
                  result.skipped +
                  " existing crops preserved. Review before accepting.",
              );
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Import failed");
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      <p>
        Packages must match this exact assembly and saved source image.
        Importing never changes existing crops or markers.
      </p>
      {pending.length > 0 && (
        <details open>
          <summary>Review {pending.length} crop suggestions</summary>
          {pending.map((item) => (
            <article key={item}>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={checked.includes(item)}
                  onChange={(event) =>
                    setChecked((old) =>
                      event.target.checked
                        ? [...old, item]
                        : old.filter((value) => value !== item),
                    )
                  }
                />{" "}
                Reference {item} ·{" "}
                {items.find((entry) => entry.item === item)?.name}
              </label>
              {notes[item] && <p>{notes[item]}</p>}
              <ComponentCrop
                image={image}
                region={suggestions[item]}
                name={"Suggested source crop for " + item}
                aspect={aspect}
              />
            </article>
          ))}
          <button
            className="button secondary"
            disabled={busy || !pending.some((item) => checked.includes(item))}
            onClick={() => {
              const accepted = pending.filter((item) => checked.includes(item));
              setChanges((old) => ({
                ...old,
                ...Object.fromEntries(
                  accepted.map((item) => [item, suggestions[item]]),
                ),
              }));
              setChecked([]);
              setReviewed(false);
              setMessage("Reviewed candidates staged. Save when ready.");
            }}
          >
            Accept reviewed component images
          </button>
        </details>
      )}
      <label>
        Component to crop
        <select
          disabled={busy}
          value={selected}
          onChange={(event) => {
            setSelected(event.target.value);
            setCorner(null);
            setCoords(["", "", "", ""]);
          }}
        >
          {items.map((item) => (
            <option key={item.item} value={item.item}>
              {item.item} · {item.name} {regionFor(item) ? "(mapped)" : ""}
            </option>
          ))}
        </select>
      </label>
      <button
        className="button secondary"
        disabled={busy || stagedCount === items.length}
        onClick={() => {
          const start = items.indexOf(current);
          const ordered = [
            ...items.slice(start + 1),
            ...items.slice(0, start + 1),
          ];
          const next = ordered.find((item) => !regionFor(item));
          if (next) {
            setSelected(next.item);
            setCorner(null);
            setCoords(["", "", "", ""]);
          }
        }}
      >
        Next unmapped component
      </button>
      <p>
        Click two opposite corners around the actual component, not its printed
        reference. Alternatively enter the crop coordinates below.
      </p>
      <div className="epc-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image}
          alt="Source diagram for component crop mapping"
          onLoad={(event) => {
            const img = event.currentTarget;
            if (img.naturalHeight)
              setAspect(img.naturalWidth / img.naturalHeight);
          }}
        />
        {region && (
          <span
            className="epc-region"
            aria-hidden="true"
            style={{
              left: region.x + "%",
              top: region.y + "%",
              width: region.width + "%",
              height: region.height + "%",
              pointerEvents: "none",
            }}
          />
        )}
        <button
          type="button"
          className="epc-position"
          aria-label={
            corner ? "Choose second crop corner" : "Choose first crop corner"
          }
          disabled={busy}
          onClick={(event) => {
            if (event.detail === 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const point = {
              x: Math.max(
                0,
                Math.min(100, ((event.clientX - rect.left) / rect.width) * 100),
              ),
              y: Math.max(
                0,
                Math.min(100, ((event.clientY - rect.top) / rect.height) * 100),
              ),
            };
            if (!corner) {
              setCorner(point);
              setMessage("Choose the opposite corner.");
              return;
            }
            manual({
              x: Math.min(corner.x, point.x),
              y: Math.min(corner.y, point.y),
              width: Math.abs(corner.x - point.x),
              height: Math.abs(corner.y - point.y),
            });
            setCorner(null);
          }}
        />
      </div>
      {region && (
        <ComponentCrop
          image={image}
          region={region}
          name={"Component crop preview for " + selected}
          aspect={aspect}
        />
      )}
      {["X (%)", "Y (%)", "Width (%)", "Height (%)"].map((label, index) => (
        <label key={label}>
          {label}
          <input
            type="number"
            min={0}
            max={100}
            step="any"
            disabled={busy}
            value={coords[index]}
            onChange={(event) =>
              setCoords((old) =>
                old.map((value, i) =>
                  i === index ? event.target.value : value,
                ),
              )
            }
          />
        </label>
      ))}
      <div className="actions flex-wrap">
        <button
          className="button secondary"
          disabled={busy || coords.some((value) => !value.trim())}
          onClick={() =>
            manual({
              x: Number(coords[0]),
              y: Number(coords[1]),
              width: Number(coords[2]),
              height: Number(coords[3]),
            })
          }
        >
          Apply crop coordinates
        </button>
        <button
          className="button secondary"
          disabled={busy || !region}
          onClick={() => {
            if (region)
              setCoords(
                [region.x, region.y, region.width, region.height].map(String),
              );
          }}
        >
          Load crop coordinates
        </button>
        <button
          className="button secondary"
          disabled={busy || !region}
          onClick={() => stage(current.item, null)}
        >
          Remove selected crop
        </button>
      </div>
      <label>
        <input
          type="checkbox"
          disabled={busy}
          checked={reviewed}
          onChange={(event) => setReviewed(event.target.checked)}
        />{" "}
        I reviewed the changed regions against the authorized source.
      </label>
      <div className="actions flex-wrap">
        <button
          className="button primary"
          disabled={busy || !reviewed || !Object.keys(changes).length}
          onClick={save}
        >
          Save component images
        </button>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() => {
            if (
              !Object.keys(changes).length ||
              window.confirm("Discard unsaved crop changes?")
            )
              onClose();
          }}
        >
          Cancel image mapping
        </button>
      </div>
      <output role="status">{message}</output>
    </section>
  );
}
