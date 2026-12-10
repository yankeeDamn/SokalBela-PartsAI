import type { EpcItem } from "./schema";
import { markerScanBounds, type ScanMargins } from "./read-markers";

type Point = EpcItem["points"][number];
type Region = NonNullable<EpcItem["region"]>;
type Anchor = { item: string; point: Point };
type Mapping = {
  item: string;
  points: (Point | null)[];
  region?: Region;
};

// Propose bounding boxes of isolated dark artwork on a light background.
// These are crop candidates, not verified component identities.
export function suggestRegions(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  anchors: Anchor[],
  mode: "dark" | "color" | "detail" = "dark",
  margins: ScanMargins = { left: 0, top: 0, right: 0, bottom: 0 },
): Record<string, Region> {
  const result: Record<string, Region> = Object.create(null);
  const size = width * height;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    size > (mode === "detail" ? 2560000 : 1440000) ||
    pixels.length !== size * 4
  )
    return result;

  const bounds = markerScanBounds(width, height, margins);
  const mask = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const x = i % width;
    const y = Math.floor(i / width);
    if (
      x < bounds.x ||
      x >= bounds.x + bounds.w ||
      y < bounds.y ||
      y >= bounds.y + bounds.h
    )
      continue;
    const j = i * 4;
    const r = pixels[j];
    const g = pixels[j + 1];
    const b = pixels[j + 2];
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const foreground =
      mode === "color" ? chroma >= 40 : r * 0.299 + g * 0.587 + b * 0.114 < 160;
    if (pixels[j + 3] > 128 && foreground) mask[i] = 1;
  }
  const queue = new Int32Array(size);
  const candidates: Region[] = [];
  for (let i = 0; i < size; i++) {
    if (!mask[i]) continue;
    let end = 1;
    let start = 0;
    queue[0] = i;
    mask[i] = 0;
    let left = width;
    let right = 0;
    let top = height;
    let bottom = 0;
    while (start < end) {
      const p = queue[start++];
      const x = p % width;
      const y = Math.floor(p / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const n = ny * width + nx;
          if (!mask[n]) continue;
          mask[n] = 0;
          queue[end++] = n;
        }
      }
    }
    const w = ((right - left + 1) / width) * 100;
    const h = ((bottom - top + 1) / height) * 100;
    // Detail mode proposes smaller isolated shapes for human review.
    // Keep the established conservative defaults for all other workflows.
    const minimum = mode === "detail" ? 0.7 : 2.5;
    if (w < minimum || h < minimum || w > 55 || h > 55 || end < 35)
      continue;
    if (
      left <= bounds.x ||
      top <= bounds.y ||
      right >= bounds.x + bounds.w - 1 ||
      bottom >= bounds.y + bounds.h - 1
    )
      continue;
    // Reject thin connected leader-line networks and mostly empty boxes.
    const area = (right - left + 1) * (bottom - top + 1);
    if (end / area < (mode === "detail" ? 0.18 : 0.08)) continue;
    candidates.push({
      x: (left / width) * 100,
      y: (top / height) * 100,
      width: w,
      height: h,
    });
    if (candidates.length > 500) return result;
  }

  const claims = new Map<number, string[]>();
  for (const { item, point } of anchors) {
    if (
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      point.x < margins.left ||
      point.x > 100 - margins.right ||
      point.y < margins.top ||
      point.y > 100 - margins.bottom
    )
      continue;
    const ranked = candidates
      .map((r, index) => ({
        index,
        distance: Math.hypot(
          Math.max(r.x - point.x, 0, point.x - r.x - r.width),
          Math.max(r.y - point.y, 0, point.y - r.y - r.height),
        ),
      }))
      .sort((a, b) => a.distance - b.distance);
    const best = ranked[0];
    if (!best || best.distance > (mode === "detail" ? 5 : 8)) continue;
    if (ranked[1] && ranked[1].distance - best.distance < 2) continue;
    claims.set(best.index, [...(claims.get(best.index) ?? []), item]);
  }
  for (const [index, items] of claims) {
    if (items.length === 1) result[items[0]] = candidates[index];
  }
  return result;
}

export async function readRegionSuggestions(
  image: string,
  anchors: Anchor[],
  mode: "dark" | "color" | "detail" = "dark",
  margins: ScanMargins = { left: 0, top: 0, right: 0, bottom: 0 },
): Promise<Record<string, Region>> {
  const img = new Image();
  img.src = image;
  await img.decode();
  if (img.naturalWidth * img.naturalHeight > 16777216)
    throw Error("Image exceeds the region detection pixel limit");
  const scale = Math.min(
    1,
    (mode === "detail" ? 1600 : 1200) /
      Math.max(img.naturalWidth, img.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Image processing unavailable");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    return suggestRegions(
      pixels,
      canvas.width,
      canvas.height,
      anchors,
      mode,
      margins,
    );
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function applyRegionSuggestions<T extends Mapping>(
  mappings: T[],
  suggestions: Record<string, Region>,
  accepted: string[],
): T[] {
  const selected = new Set(accepted);
  return mappings.map((m) =>
    !m.region && selected.has(m.item) && Object.hasOwn(suggestions, m.item)
      ? { ...m, region: suggestions[m.item] }
      : m,
  );
}

export function markersFromRegions(mappings: Mapping[]): Record<string, Point> {
  const result: Record<string, Point> = Object.create(null);
  for (const m of mappings) {
    if (m.points.length !== 1 || m.points[0] !== null || !m.region) continue;
    result[m.item] = {
      x: m.region.x + m.region.width / 2,
      y: m.region.y + m.region.height / 2,
    };
  }
  return result;
}
