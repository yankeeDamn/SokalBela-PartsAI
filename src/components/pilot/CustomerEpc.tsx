"use client";

import { PhotoViewer } from "@/components/pilot/PhotoViewer";
import { useRef, useState } from "react";
import Link from "next/link";
import { SharePart } from "./SharePart";
import type { PublicComponent } from "@/server/public-epc";

function csvCell(value: string | number | null) {
  let s = String(value ?? "");
  if (/^\s*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}

export function CustomerEpc({
  image,
  items,
  anchor,
  preview = false,
}: {
  image: string;
  items: PublicComponent[];
  anchor?: string;
  preview?: boolean;
}) {
  const [selected, setSelected] = useState(
    items.find((i) => i.part_id === anchor)?.item ?? items[0].item,
  );
  const [pointIndex, setPointIndex] = useState(0);
  const [aspect, setAspect] = useState(1);
  const [onlySelected, setOnlySelected] = useState(false);
  const [outlineMarkers, setOutlineMarkers] = useState(false);
  const [showCrop, setShowCrop] = useState(
    preview || !(items.find((i) => i.part_id === anchor) ?? items[0]).media,
  );
  const [photoId, setPhotoId] = useState("");
  const [zoom, setZoom] = useState(100);
  const viewportRef = useRef<HTMLDivElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const markerDialog = useRef<HTMLDialogElement>(null);
  const [choices, setChoices] = useState<
    { component: PublicComponent; position: number }[]
  >([]);
  const [wide, setWide] = useState(false);
  const [q, setQ] = useState("");
  const [wearOnly, setWearOnly] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const part = items.find((i) => i.item === selected) ?? items[0];
  const point = part.points[pointIndex] ?? part.points[0];
  const focusSize = 30;
  const focusX = Math.max(0, Math.min(100 - focusSize, point.x - 15));
  const focusY = Math.max(0, Math.min(100 - focusSize, point.y - 15));
  const photo = part.mediaOptions?.find((m) => m.id === photoId) ?? part.media;
  const region = part.region;
  const focus = region ?? {
    x: focusX,
    y: focusY,
    width: focusSize,
    height: focusSize,
  };
  const visible = items.filter(
    (i) =>
      (!wearOnly || i.wear) &&
      [i.item, i.number, i.name].some((v) =>
        v.toLowerCase().includes(q.trim().toLowerCase()),
      ),
  );
  const markers = visible.filter((i) => !onlySelected || i.item === selected);
  function selectPosition(component: PublicComponent, position: number) {
    setSelected(component.item);
    setPointIndex(position);
    setPhotoId("");
    setShowCrop(preview || !component.media);
  }

  function focusSelected() {
    setZoom(200);
    requestAnimationFrame(() => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const stage = viewport.firstElementChild;
      if (!(stage instanceof HTMLElement)) return;
      const x = region ? region.x + region.width / 2 : point.x;
      const y = region ? region.y + region.height / 2 : point.y;
      viewport.scrollTo({
        left: (stage.offsetWidth * x) / 100 - viewport.clientWidth / 2,
        top: (stage.offsetHeight * y) / 100 - viewport.clientHeight / 2,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    });
  }

  function download() {
    const lines = [
      ["Item", "Part number", "Description", "Quantity per set"],
      ...items
        .filter((i) => pick.includes(i.item))
        .map((i) => [i.item, i.number, i.name, i.quantity]),
    ];
    const blob = new Blob(
      [lines.map((line) => line.map(csvCell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "assembly-pick-list.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="workspace-panel epc-panel customer-component-panel">
      <div className="customer-card-heading">
        <div>
          <p className="kicker">Interactive component explorer</p>
          <h2>Explore the assembly</h2>
        </div>
        <span className="customer-tag">{items.length} components</span>
      </div>
      <h3>Find a component by number or name</h3>
      <div className="task customer-component-search">
        <label>
          Search components
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Item, part number or name"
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
        {visible.length} {preview ? "preview" : "published"} component entries
      </p>
      {!visible.length && (
        <p className="customer-empty-state">
          No matching components. Clear your search or filters.
        </p>
      )}
      <div className="actions flex-wrap customer-viewer-toolbar">
        <button
          className="button secondary"
          aria-label="Zoom out"
          disabled={zoom <= 100}
          onClick={() => setZoom(Math.max(100, zoom - 25))}
        >
          −
        </button>
        <span className="customer-tag">{zoom}%</span>
        <button
          className="button secondary"
          aria-label="Zoom in"
          disabled={zoom >= 300}
          onClick={() => setZoom(Math.min(300, zoom + 25))}
        >
          +
        </button>
        <button
          className="button secondary"
          onClick={() => {
            setZoom(100);
            viewportRef.current?.scrollTo({ left: 0, top: 0 });
          }}
        >
          Reset zoom
        </button>
        <button className="button secondary" onClick={focusSelected}>
          Focus selected component
        </button>
        <button
          className="button secondary"
          onClick={() =>
            inspectorRef.current?.scrollIntoView({ block: "nearest" })
          }
        >
          Selected part details
        </button>
        <button
          className="button secondary"
          aria-pressed={wide}
          onClick={() => setWide(!wide)}
        >
          {wide ? "Show side panel" : "Expand diagram"}
        </button>
        <button
          className="button secondary"
          aria-pressed={onlySelected}
          onClick={() => setOnlySelected(!onlySelected)}
        >
          {onlySelected ? "Show all markers" : "Show selected marker only"}
        </button>
        <button
          className="button secondary"
          aria-pressed={outlineMarkers}
          onClick={() => setOutlineMarkers(!outlineMarkers)}
        >
          {outlineMarkers ? "Show numbered markers" : "Use source labels"}
        </button>
      </div>
      <p>
        {preview
          ? "Private customer preview. No public access or procurement actions."
          : "Select a numbered marker or component row. Only eligible published components are interactive."}
      </p>
      <div className={"epc-layout" + (wide ? " epc-expanded" : "")}>
        <div className="epc-viewport" ref={viewportRef}>
          <div className="epc-stage" style={{ width: zoom + "%" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image}
              alt="Authorized exploded assembly diagram"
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
                }}
              />
            )}
            {markers.flatMap((i) =>
              i.points.map((p, index) => (
                <button
                  type="button"
                  key={i.item + ":" + index}
                  className={
                    "epc-marker" +
                    (i.wear ? " wear" : "") +
                    (selected === i.item ? " active" : "")
                  }
                  style={{
                    left: p.x + "%",
                    top: p.y + "%",
                    ...(outlineMarkers
                      ? {
                          background: "transparent",
                          color: "transparent",
                          border:
                            selected === i.item
                              ? "3px solid #2563eb"
                              : "1px solid #64748b",
                          boxShadow: "none",
                        }
                      : {}),
                  }}
                  aria-label={"Item " + i.item + ": " + i.name}
                  aria-pressed={selected === i.item}
                  data-position={index}
                  onClick={(event) => {
                    // Keyboard activation already identifies a specific marker.
                    if (event.detail && markerDialog.current) {
                      const hits = document
                        .elementsFromPoint(event.clientX, event.clientY)
                        .flatMap((element) => {
                          if (
                            !(element instanceof HTMLButtonElement) ||
                            !element.classList.contains("epc-marker") ||
                            !viewportRef.current?.contains(element)
                          )
                            return [];
                          const component = markers.find(
                            (entry) => entry.item === element.dataset.item,
                          );
                          return component
                            ? [
                                {
                                  component,
                                  position: Number(element.dataset.position),
                                },
                              ]
                            : [];
                        });
                      if (hits.length > 1) {
                        setChoices(hits);
                        markerDialog.current.showModal();
                        return;
                      }
                    }
                    selectPosition(i, index);
                  }}
                  data-item={i.item}
                >
                  {i.item}
                </button>
              )),
            )}
          </div>
        </div>
        <dialog
          ref={markerDialog}
          aria-label="Choose a component"
          className="marker-choices"
          onClose={() => setChoices([])}
        >
          <h3>Choose a component</h3>
          {choices.map(({ component, position }) => (
            <button
              type="button"
              className="button secondary"
              key={component.item + ":" + position}
              onClick={() => {
                selectPosition(component, position);
                markerDialog.current?.close();
              }}
            >
              {component.item} · {component.name} · {component.number}
              {component.points.length > 1 && " · Position " + (position + 1)}
            </button>
          ))}
          <button
            type="button"
            className="text-link"
            onClick={() => markerDialog.current?.close()}
          >
            Cancel
          </button>
        </dialog>
        <aside
          className="epc-inspector"
          aria-label="Selected component"
          ref={inspectorRef}
        >
          <p className="kicker">Selected component / {part.item}</p>
          <h3>
            {part.item} · {part.name}
          </h3>
          <p className="part-number">{part.number}</p>
          <p>Quantity per set: {part.quantity ?? "Unknown"}</p>
          {part.wear && <p>Wear and tear part (catalogue classification)</p>}
          {!preview && photo && (
            <figure className="epc-component-focus">
              <PhotoViewer src={"/api/media/" + photo.id} label={part.name}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={"/api/media/" + photo.id}
                  alt={"Approved component image: " + part.name}
                  style={{
                    width: "100%",
                    maxHeight: 260,
                    objectFit: "contain",
                  }}
                />
              </PhotoViewer>
              <figcaption>
                Approved {photo.illustrative ? "illustrative" : "technical"}{" "}
                image · {photo.view_type}
              </figcaption>
              {(part.mediaOptions?.length ?? 0) > 1 && (
                <label>
                  Other approved images
                  <select
                    value={photo.id}
                    onChange={(e) => setPhotoId(e.target.value)}
                  >
                    {part.mediaOptions?.map((m, index) => (
                      <option key={m.id} value={m.id}>
                        {index + 1} · {m.view_type}
                        {m.illustrative ? " · Illustration" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </figure>
          )}
          {!preview && !photo && (
            <p>No approved individual component image yet.</p>
          )}
          <button
            type="button"
            className="button secondary"
            aria-expanded={showCrop}
            onClick={() => setShowCrop(!showCrop)}
          >
            {showCrop ? "Hide source crop" : "Show source crop"}
          </button>
          {showCrop && (
            <figure className="epc-component-focus">
              <svg
                role="img"
                aria-label={"Magnified diagram region for " + part.name}
                viewBox={`${focus.x} ${focus.y} ${focus.width} ${focus.height}`}
                preserveAspectRatio="none"
                style={{
                  width: "100%",
                  aspectRatio: (aspect * focus.width) / focus.height,
                }}
              >
                <image
                  href={image}
                  width={100}
                  height={100}
                  preserveAspectRatio="none"
                />
                {!region && (
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={1.8}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
              <figcaption>
                {region
                  ? "Administrator-mapped component region. Confirm identity against the source."
                  : "Magnified source region near marker " +
                    part.item +
                    ". Not an isolated component image; check the actual part against the source."}
              </figcaption>
            </figure>
          )}
          {part.points.length > 1 && (
            <label>
              Component marker position
              <select
                value={pointIndex}
                onChange={(event) => setPointIndex(Number(event.target.value))}
              >
                {part.points.map((_, index) => (
                  <option key={index} value={index}>
                    Position {index + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!preview && (
            <>
              <SharePart
                key={part.part_id}
                id={part.part_id}
                name={part.name}
                number={part.number}
              />
              <Link
                className="button primary"
                href={"/discover/" + part.part_id + "/"}
              >
                View part details
              </Link>
              <Link
                className="button secondary"
                href={"/suppliers/?part=" + part.part_id}
              >
                Find verified suppliers
              </Link>
              <Link
                className="button secondary"
                href={"/operations/?part=" + part.part_id + "&section=rfq#rfq"}
              >
                Request quotation
              </Link>
            </>
          )}
          <button
            className="button secondary"
            onClick={() =>
              setPick((old) =>
                old.includes(part.item)
                  ? old.filter((i) => i !== part.item)
                  : [...old, part.item],
              )
            }
          >
            {pick.includes(part.item)
              ? "Remove from pick list"
              : "Add to pick list"}
          </button>
        </aside>
      </div>
      <div className="epc-table">
        {visible.map((i) => (
          <button
            key={i.item}
            type="button"
            aria-pressed={selected === i.item}
            onClick={() => {
              selectPosition(i, 0);
              if (window.matchMedia("(max-width: 800px)").matches) {
                inspectorRef.current?.scrollIntoView({ block: "nearest" });
              }
            }}
          >
            <strong>
              {i.item} · {i.name}
            </strong>
            <span>
              {i.number} · Qty {i.quantity ?? "—"}
            </span>
            <span className="customer-tag">
              {selected === i.item ? "Selected" : "Inspect component"}
            </span>
          </button>
        ))}
      </div>
      {pick.length > 0 && (
        <section className="epc-inspector">
          <h3>Component pick list ({pick.length})</h3>
          {items
            .filter((i) => pick.includes(i.item))
            .map((i) => (
              <p key={i.item}>
                {i.item} · {i.number} · {i.name}
              </p>
            ))}
          <button className="button primary" onClick={download}>
            Download CSV pick list
          </button>
        </section>
      )}
      <p>
        Catalogue relationships are not verified vehicle fitment or
        interchangeability. Assembly quantities are not stock or purchase
        quantities. Confirm technical specifications before ordering.
      </p>
    </section>
  );
}
