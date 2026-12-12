"use client";
import { useRef, useState, type ReactNode } from "react";
import "./PhotoViewer.css";

const initial = { scale: 1, x: 0, y: 0 };
type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function PhotoViewer({
  src,
  label,
  children,
}: {
  src: string;
  label: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [view, setView] = useState(initial);
  const [open, setOpen] = useState(false);
  function move(factor: number, x = 0, y = 0) {
    const w = stage.current?.clientWidth ?? 0,
      h = stage.current?.clientHeight ?? 0;
    setView((v) => {
      const scale = Math.max(1, Math.min(6, v.scale * factor));
      const clamp = (offset: number, size: number) =>
        Math.sign(offset) *
        Math.min(Math.abs(offset), (size * (scale - 1)) / 2);
      return {
        scale,
        x: clamp((v.x * scale) / v.scale + x, w),
        y: clamp((v.y * scale) / v.scale + y, h),
      };
    });
  }
  return (
    <>
      <button
        className="photo-viewer-open"
        type="button"
        aria-label={"Expand photo · " + label}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        {children}
        <span>Full screen</span>
      </button>
      <dialog
        ref={dialog}
        className="photo-viewer-modal"
        aria-label={"Photo viewer · " + label}
        onClose={() => {
          pointers.current.clear();
          setOpen(false);
          setView(initial);
        }}
        onKeyDown={(e) => {
          const offsets: Record<string, [number, number]> = {
            ArrowLeft: [60, 0],
            ArrowRight: [-60, 0],
            ArrowUp: [0, 60],
            ArrowDown: [0, -60],
          };
          if (Object.hasOwn(offsets, e.key)) {
            e.preventDefault();
            move(1, ...offsets[e.key]);
          }
        }}
      >
        <div className="photo-viewer-tools">
          <button type="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
          <button
            type="button"
            aria-label="Reduce photo"
            disabled={view.scale <= 1}
            onClick={() => move(1 / 1.5)}
          >
            −
          </button>
          <output>{Math.round(view.scale * 100)}%</output>
          <button
            type="button"
            aria-label="Enlarge photo"
            disabled={view.scale >= 6}
            onClick={() => move(1.5)}
          >
            +
          </button>
          <button type="button" onClick={() => setView(initial)}>
            Reset
          </button>
        </div>
        <div
          className="photo-viewer-stage"
          ref={stage}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
          onPointerMove={(e) => {
            const points = pointers.current,
              prev = points.get(e.pointerId);
            if (!prev) return;
            const next = { x: e.clientX, y: e.clientY };
            const other = [...points].find(([id]) => id !== e.pointerId)?.[1];
            points.set(e.pointerId, next);
            if (other)
              move(distance(next, other) / Math.max(1, distance(prev, other)));
            else move(1, next.x - prev.x, next.y - prev.y);
          }}
        >
          {open && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              draggable={false}
              src={src}
              alt={label}
              style={{
                transform:
                  "translate(" +
                  view.x +
                  "px," +
                  view.y +
                  "px) scale(" +
                  view.scale +
                  ")",
              }}
            />
          )}
        </div>
        <p>Pinch or use + to zoom. Drag or use arrow keys to pan.</p>
      </dialog>
    </>
  );
}
