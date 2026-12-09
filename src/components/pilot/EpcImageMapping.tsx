"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  applyMarkerSuggestions,
  applyRepeatedMarkers,
  pendingRepeatedMarkers,
  nextPendingMarker,
  pendingMarkerSuggestions,
} from "@/modules/epc/read-markers";
import {
  applyRegionSuggestions,
  markersFromRegions,
  readRegionSuggestions,
} from "@/modules/epc/read-regions";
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
  const [autoSave, setAutoSave] = useState(Boolean(draft));
  const [savedMappings, setSavedMappings] = useState(draft?.mappings ?? []);
  const [currentRevision, setCurrentRevision] = useState(revision);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [ignoreTable, setIgnoreTable] = useState(true);
  const [regionSuggestions, setRegionSuggestions] = useState<
    Record<string, NonNullable<EpcItem["region"]>>
  >({});
  const [regionExcluded, setRegionExcluded] = useState<string[]>([]);
  const [regionMode, setRegionMode] = useState<"dark" | "color">("dark");
  const [formChange, setFormChange] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const autoSubmitRef = useRef<HTMLButtonElement>(null);
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  const [suggestions, setSuggestions] = useState<Record<string, Point>>({});
  const [repeated, setRepeated] = useState<Record<string, Point[]>>({});
  const [repeatChecked, setRepeatChecked] = useState<string[]>([]);
  const [selected, setSelected] = useState(0);
  const [marker, setMarker] = useState(0);
  const [mode, setMode] = useState<"marker" | "region">("marker");
  const [corner, setCorner] = useState<Point | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [zoom, setZoom] = useState(100);
  const [trim, setTrim] = useState({ left: 0, top: 0, right: 0, bottom: 0 });
  const [scanMargins, setScanMargins] = useState({
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
  });
  const total = items.reduce((n, i) => n + i.points.length, 0);
  const done = mappings.reduce(
    (n, i) => n + i.points.filter(Boolean).length,
    0,
  );
  const mapped = mappings[selected];
  const placingMissing = mode === "marker" && mapped?.points[marker] === null;
  const pending = pendingMarkerSuggestions(mappings, suggestions);
  const repeatedPending = pendingRepeatedMarkers(mappings, repeated);
  const repeatedAccepted = repeatedPending.filter((item) =>
    repeatChecked.includes(item),
  );
  const accepted = pending.filter((item) => !excluded.includes(item));
  const regionPending = mappings
    .filter((m) => !m.region && Object.hasOwn(regionSuggestions, m.item))
    .map((m) => m.item);
  const regionAccepted = regionPending.filter(
    (item) => !regionExcluded.includes(item),
  );

  useEffect(() => {
    if (
      !autoSave ||
      busy ||
      imageChanged ||
      mappings === savedMappings ||
      !draft
    )
      return;
    const timer = window.setTimeout(() => {
      const form = formRef.current;
      const submitter = autoSubmitRef.current;
      if (form?.checkValidity() && submitter) form.requestSubmit(submitter);
    }, 30000);
    return () => window.clearTimeout(timer);
  }, [
    autoSave,
    busy,
    imageChanged,
    mappings,
    savedMappings,
    draft,
    formChange,
  ]);

  function selectPending(next: Mapping[], start: number) {
    const position = nextPendingMarker(next, start);
    if (!position) return;
    setSelected(position.index);
    setMarker(position.marker);
    setCorner(null);
    setMode("marker");
  }

  function jumpPending() {
    const position = nextPendingMarker(mappings, selected);
    if (!position) return;
    selectPending(mappings, selected);
    setMessage(
      "Click reference " + mappings[position.index].item + " on the image.",
    );
  }

  function applyBulk() {
    if (!accepted.length) return;
    if (
      !window.confirm(
        "Accept " +
          accepted.length +
          " reviewed label positions? Existing markers will not change.",
      )
    )
      return;
    const next = applyMarkerSuggestions(mappings, suggestions, accepted);
    setMappings(next);
    setMessage(
      accepted.length + " label positions mapped. Review before release.",
    );
    selectPending(next, selected);
  }

  function moveMarker(
    event: PointerEvent<HTMLButtonElement>,
    index: number,
    point: number,
  ) {
    const origin = dragOrigin.current;
    dragOrigin.current = null;
    if (!origin || busy || mode !== "marker") return;
    const stage = event.currentTarget.parentElement;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setSelected(index);
    setMarker(point);
    setCorner(null);
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) < 4)
      return;
    const clamp = (n: number) =>
      Math.round(Math.max(0, Math.min(100, n)) * 100) / 100;
    const p = {
      x: clamp(((event.clientX - rect.left) / rect.width) * 100),
      y: clamp(((event.clientY - rect.top) / rect.height) * 100),
    };
    setMappings((old) =>
      old.map((m, i) =>
        i === index
          ? { ...m, points: m.points.map((v, j) => (j === point ? p : v)) }
          : m,
      ),
    );
    setRegionSuggestions({});
    setMessage("Marker moved. Review before saving.");
  }

  function resetMapping() {
    setRegionSuggestions({});
    setRegionExcluded([]);
    setSuggestions({});
    setRepeated({});
    setRepeatChecked([]);
    setExcluded([]);
    setAutoSave(false);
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

  async function proposeRegions(labels: Record<string, Point>) {
    const anchors = mappings.flatMap((m) => {
      if (m.points.length !== 1) return [];
      const point =
        m.points[0] ?? (Object.hasOwn(labels, m.item) ? labels[m.item] : null);
      return point ? [{ item: m.item, point }] : [];
    });
    const result = await readRegionSuggestions(
      image,
      anchors,
      regionMode,
      scanMargins,
    );
    const valid = Object.fromEntries(
      Object.entries(result).filter(
        ([, region]) => epcRegion.safeParse(region).success,
      ),
    );
    setRegionSuggestions(valid);
    setRegionExcluded([]);
    return mappings.filter((m) => !m.region && Object.hasOwn(valid, m.item))
      .length;
  }

  async function detectRegions() {
    if (!image || busy) return;
    setBusy(true);
    setRegionSuggestions({});
    try {
      const count = await proposeRegions(suggestions);
      setMode("region");
      setCorner(null);
      setMessage(
        count + " possible crop regions. Review each before accepting.",
      );
    } catch {
      setMessage("Region detection unavailable. Manual regions are optional.");
    } finally {
      setBusy(false);
    }
  }

  function acceptRegions() {
    if (!regionAccepted.length) return;
    if (
      !window.confirm(
        "Accept " + regionAccepted.length + " reviewed crop regions?",
      )
    )
      return;
    setMappings((old) =>
      applyRegionSuggestions(old, regionSuggestions, regionAccepted),
    );
    setRegionSuggestions({});
    setMessage("Reviewed regions mapped. No separate save is required.");
  }

  function suggestRegionCenters() {
    const centers = markersFromRegions(mappings);
    setSuggestions(centers);
    setExcluded([]);
    setMode("marker");
    setCorner(null);
    setMessage(
      Object.keys(centers).length +
        " possible component-center markers. Review before accepting.",
    );
  }

  async function detectMarkers() {
    if (!image || busy) return;
    setBusy(true);
    setMessage("Scanning labels, including enlarged numeric tiles…");
    setSuggestions({});
    setRepeated({});
    setRepeatChecked([]);
    setExcluded([]);
    setRegionSuggestions({});
    try {
      const { readMarkerSuggestions } =
        await import("@/modules/epc/read-markers");
      let tableCells = 0;
      let repeats: Record<string, Point[]> = {};
      const result = await readMarkerSuggestions(
        image,
        mappings
          .filter((m) => m.points.every((p) => p === null))
          .map((m) => m.item),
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
      setMode("marker");
      setCorner(null);
      let regions = 0;
      try {
        regions = await proposeRegions(result);
      } catch {
        // Marker review is still available when region detection fails.
      }
      setMessage(
        Object.keys(result).length +
          " possible unique marker labels, " +
          pendingRepeatedMarkers(mappings, repeats).length +
          " repeated groups and " +
          regions +
          " possible crop regions. " +
          tableCells +
          " likely table cells ignored. Review before accepting.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error && error.message.startsWith("Leave at least 5%")
          ? error.message
          : "Automatic detection unavailable. You can continue manual mapping.",
      );
    } finally {
      setBusy(false);
    }
  }

  function acceptSuggestion() {
    if (!mapped || !pending.includes(mapped.item)) return;
    const next = applyMarkerSuggestions(mappings, suggestions, [mapped.item]);
    setMappings(next);
    if (advance) selectPending(next, selected + 1);
  }

  function place(event: MouseEvent<HTMLButtonElement>) {
    if (busy || !mapped) return;
    const imageElement =
      event.currentTarget.parentElement?.querySelector("img");
    if (!imageElement) return;
    const rect = imageElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (event.detail === 0 && event.clientX === 0 && event.clientY === 0) {
      setMessage("Use your mouse or touch to select a point on the image.");
      return;
    }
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
    setRegionSuggestions({});
    const next = mappings.map((m, i) =>
      i === selected
        ? { ...m, points: m.points.map((v, j) => (j === marker ? p : v)) }
        : m,
    );
    setMappings(next);
    const placed = next.reduce(
      (n, m) => n + m.points.filter(Boolean).length,
      0,
    );
    setMessage(
      "Reference " +
        mapped.item +
        " placed. " +
        placed +
        " of " +
        total +
        " markers mapped.",
    );
    const remaining = next[selected].points.indexOf(null);
    if (remaining !== -1) setMarker(remaining);
    else if (advance) selectPending(next, selected + 1);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !image) return;
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
      "value",
    );
    const finish = action === "finish";
    const automatic = action === "autosave";
    if (automatic && (!autoSave || !draft || imageChanged)) return;
    if (finish && done !== total) {
      setMessage("Place every marker before completing the replacement.");
      return;
    }
    const fields = new FormData(event.currentTarget);
    if (
      !automatic &&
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
        revision: currentRevision,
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
      if (automatic) {
        if (typeof result.revision !== "string")
          throw Error("Saved draft revision unavailable. Refresh to resume.");
        setCurrentRevision(result.revision);
        setSavedMappings(mappings);
        setMessage("Private mapping progress autosaved.");
        return;
      }
      setMessage(
        finish
          ? "Diagram replaced privately. Review before releasing."
          : "Private draft saved. Resume mapping from this assembly.",
      );
      setImage("");
      setMappings([]);
      window.location.reload();
    } catch (error) {
      if (automatic) setAutoSave(false);
      setMessage(error instanceof Error ? error.message : "Replacement failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      ref={formRef}
      className="task"
      onSubmit={save}
      onChange={() => setFormChange((old) => old + 1)}
    >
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
            <p>
              Only numbered markers are required for completion. Crop regions
              are optional; save all reviewed positions together.
            </p>
            <label>
              <input
                type="checkbox"
                checked={advance}
                onChange={(event) => setAdvance(event.target.checked)}
              />{" "}
              Automatically advance to the next component
            </label>
            <details>
              <summary>Limit OCR to diagram area (optional)</summary>
              <p>
                Exclude the printed parts table, title or legend from scanning
                without cropping the original image or changing saved markers.
                Enter the percentage to ignore from each edge.
              </p>
              {(["left", "top", "right", "bottom"] as const).map((side) => (
                <label key={side}>
                  Ignore {side} edge (%)
                  <input
                    type="number"
                    step={1}
                    disabled={busy}
                    value={scanMargins[side]}
                    onChange={(event) => {
                      const value = Math.max(
                        0,
                        Math.min(90, Number(event.target.value)),
                      );
                      setScanMargins((old) => ({ ...old, [side]: value }));
                      setSuggestions({});
                      setRepeated({});
                      setRepeatChecked([]);
                      setExcluded([]);
                      setRegionSuggestions({});
                      setRegionExcluded([]);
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
                  setRegionSuggestions({});
                  setRegionExcluded([]);
                }}
              />{" "}
              Ignore likely parts-table reference cells
            </label>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => void detectMarkers()}
              >
                Suggest numbered markers (OCR)
              </button>
              {mapped && pending.includes(mapped.item) && (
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
              OCR suggestions locate printed labels. Component-center
              suggestions use reviewed regions instead. Check all positions.
            </p>
            <label>
              Component artwork detection
              <select
                value={regionMode}
                disabled={busy}
                onChange={(event) => {
                  setRegionMode(
                    event.target.value === "color" ? "color" : "dark",
                  );
                  setRegionSuggestions({});
                  setRegionExcluded([]);
                }}
              >
                <option value="dark">Dark or monochrome artwork</option>
                <option value="color">
                  Color artwork (ignore neutral lines)
                </option>
              </select>
            </label>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => void detectRegions()}
              >
                Suggest component regions
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={!Object.keys(markersFromRegions(mappings)).length}
                onClick={suggestRegionCenters}
              >
                Suggest missing markers from mapped regions
              </button>
            </div>
            {regionPending.length > 0 && (
              <details open>
                <summary>Review {regionPending.length} crop regions</summary>
                <p>
                  These are approximate artwork bounds, not verified component
                  outlines. Select region mode to see the preview rectangles.
                  Uncheck incorrect crops.
                </p>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setMode("region");
                    setCorner(null);
                  }}
                >
                  Preview suggested regions
                </button>
                <div style={{ maxHeight: 220, overflowY: "auto" }}>
                  {regionPending.map((item) => (
                    <label key={item}>
                      <input
                        type="checkbox"
                        checked={!regionExcluded.includes(item)}
                        onChange={(event) =>
                          setRegionExcluded((old) =>
                            event.target.checked
                              ? old.filter((v) => v !== item)
                              : [...old, item],
                          )
                        }
                      />{" "}
                      Component {item}
                      <svg
                        role="img"
                        aria-label={"Suggested crop for " + item}
                        viewBox={`${regionSuggestions[item].x} ${regionSuggestions[item].y} ${regionSuggestions[item].width} ${regionSuggestions[item].height}`}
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
                </div>
                <button
                  type="button"
                  className="button secondary"
                  disabled={!regionAccepted.length}
                  onClick={acceptRegions}
                >
                  Accept {regionAccepted.length} reviewed regions
                </button>
              </details>
            )}
            {message && <p aria-live="polite">{message}</p>}
            {repeatedPending.length > 0 && (
              <details open>
                <summary>Review repeated label groups</summary>
                <p>
                  Check every preview in a group. Only wholly unmapped
                  components with matching marker counts can be accepted.
                </p>
                {repeatedPending.map((item) => (
                  <fieldset key={item}>
                    <legend>
                      Reference {item} · {repeated[item].length} positions
                    </legend>
                    {repeated[item].map((point, index) => (
                      <svg
                        key={index}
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
                    ))}
                    <label>
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={repeatChecked.includes(item)}
                        onChange={(event) =>
                          setRepeatChecked((old) =>
                            event.target.checked
                              ? [...old, item]
                              : old.filter((value) => value !== item),
                          )
                        }
                      />{" "}
                      I reviewed all positions for reference {item}
                    </label>
                  </fieldset>
                ))}
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy || !repeatedAccepted.length}
                  onClick={() => {
                    const next = applyRepeatedMarkers(
                      mappings,
                      repeated,
                      repeatedAccepted,
                    );
                    setMappings(next);
                    setRepeatChecked([]);
                    setMessage(
                      "Reviewed groups mapped. Existing positions kept.",
                    );
                    selectPending(next, selected);
                  }}
                >
                  Accept reviewed repeated groups
                </button>
              </details>
            )}
            {pending.length > 0 && (
              <details open>
                <summary>Review {pending.length} suggested positions</summary>
                <p>
                  Match the numbered preview labels to your image. Uncheck any
                  uncertain positions. Already mapped markers are protected.
                </p>
                <div style={{ maxHeight: 220, overflowY: "auto" }}>
                  {pending.map((item) => (
                    <label key={item}>
                      <input
                        type="checkbox"
                        checked={!excluded.includes(item)}
                        onChange={(event) =>
                          setExcluded((old) =>
                            event.target.checked
                              ? old.filter((v) => v !== item)
                              : [...old, item],
                          )
                        }
                      />{" "}
                      Reference {item}
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="button secondary"
                  disabled={!accepted.length}
                  onClick={applyBulk}
                >
                  Accept {accepted.length} reviewed suggestions
                </button>
              </details>
            )}
            <button
              type="button"
              className="button secondary"
              disabled={done === total}
              onClick={jumpPending}
            >
              Jump to next unplaced marker
            </button>
            <p>
              Click the selected reference on the image. To correct an existing
              marker, choose its component and placed point first.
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
            <div
              role="status"
              style={{ padding: 12, border: "1px solid var(--line)" }}
            >
              <strong>
                Mapping progress: {done} / {total}
              </strong>
              <p>
                {mode === "marker"
                  ? (placingMissing
                      ? "Click reference "
                      : "Correct reference ") +
                    mapped.item +
                    " — " +
                    items[selected].name
                  : "Select two corners for component " + mapped.item}
              </p>
            </div>
            <div className="epc-viewport">
              <div className="epc-stage" style={{ width: zoom + "%" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Replacement diagram preview" />
                <button
                  type="button"
                  className="epc-position"
                  aria-label="Map position on replacement image"
                  style={{
                    width: "100%",
                    height: "100%",
                    padding: 0,
                    margin: 0,
                    justifySelf: "stretch",
                    alignSelf: "stretch",
                    pointerEvents: "auto",
                  }}
                  onClick={place}
                />
                {mode === "marker" &&
                  accepted.map((item) => (
                    <span
                      key={item}
                      className="epc-marker"
                      style={{
                        left: suggestions[item].x + "%",
                        top: suggestions[item].y + "%",
                        pointerEvents: "none",
                        opacity: 0.75,
                      }}
                    >
                      {item}?
                    </span>
                  ))}
                {mode === "region" &&
                  regionAccepted.map((item) => {
                    const region = regionSuggestions[item];
                    return (
                      <span
                        key={item}
                        className="epc-region"
                        style={{
                          left: region.x + "%",
                          top: region.y + "%",
                          width: region.width + "%",
                          height: region.height + "%",
                          pointerEvents: "none",
                          borderStyle: "dashed",
                        }}
                      >
                        {item}?
                      </span>
                    );
                  })}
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
                {mappings.map((m, index) =>
                  m.points.map(
                    (p, point) =>
                      p &&
                      (mode === "marker" || index === selected) && (
                        <button
                          type="button"
                          key={m.item + ":" + point}
                          aria-label={
                            "Correct marker " +
                            m.item +
                            " (" +
                            (point + 1) +
                            ")"
                          }
                          className={
                            "epc-marker" + (index === selected ? " active" : "")
                          }
                          style={{
                            left: p.x + "%",
                            top: p.y + "%",
                            pointerEvents:
                              mode === "marker" && !placingMissing
                                ? "auto"
                                : "none",
                            touchAction: "none",
                            cursor: "grab",
                          }}
                          disabled={mode !== "marker"}
                          onPointerDown={(event) => {
                            if (event.button !== 0) return;
                            dragOrigin.current = {
                              x: event.clientX,
                              y: event.clientY,
                            };
                            event.currentTarget.setPointerCapture(
                              event.pointerId,
                            );
                          }}
                          onPointerUp={(event) =>
                            moveMarker(event, index, point)
                          }
                          onPointerCancel={() => {
                            dragOrigin.current = null;
                          }}
                          onClick={() => {
                            setSelected(index);
                            setMarker(point);
                            setCorner(null);
                          }}
                        >
                          {m.item}
                        </button>
                      ),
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
        {draft && !imageChanged && (
          <label>
            <input
              type="checkbox"
              checked={autoSave}
              onChange={(event) => setAutoSave(event.target.checked)}
            />{" "}
            Autosave private progress after 30 seconds of inactivity (requires
            rights confirmation and REPLACE above)
          </label>
        )}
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
        <button ref={autoSubmitRef} type="submit" value="autosave" hidden />
        {done !== total && (
          <p>
            {total - done} marker positions remain before completion. Optional
            regions alone do not count as markers.
          </p>
        )}
      </fieldset>
      <output role="status">{message}</output>
    </form>
  );
}
