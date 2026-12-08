type Point = { x: number; y: number };
type Word = {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
};

export function normalizeMarkerLabel(text: string): string {
  return text
    .trim()
    .replace(/^[([{（]+|[)\]}）]+$/g, "")
    .trim();
}

// Repeated reads of the same position are corroboration, not duplicates.
// Different locations for the same label remain ambiguous.
export function mergeMarkerReads(
  passes: Record<string, Point>[],
): Record<string, Point> {
  const grouped = new Map<string, Point[]>();
  for (const pass of passes) {
    for (const [item, point] of Object.entries(pass)) {
      const group = grouped.get(item) ?? [];
      group.push(point);
      grouped.set(item, group);
    }
  }
  const result: Record<string, Point> = {};
  for (const [item, group] of grouped) {
    if (
      group.every((p) =>
        group.every((q) => Math.hypot(p.x - q.x, p.y - q.y) <= 1.5),
      )
    )
      result[item] = group[0];
  }
  return result;
}

export function markerSuggestions(
  words: Word[],
  references: string[],
  width: number,
  height: number,
): Record<string, Point> {
  const result: Record<string, Point> = {};
  if (width <= 0 || height <= 0) return result;
  for (const reference of references) {
    if (!/^\d+(?:\.\d+)*$/.test(reference)) continue;
    const matches = words.filter(
      (word) => normalizeMarkerLabel(word.text) === reference,
    );
    if (matches.length !== 1 || matches[0].confidence < 75) continue;
    const box = matches[0].bbox;
    const x = ((box.x0 + box.x1) / 2 / width) * 100;
    const y = ((box.y0 + box.y1) / 2 / height) * 100;
    if (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      x >= 0 &&
      x <= 100 &&
      y >= 0 &&
      y <= 100
    )
      result[reference] = { x, y };
  }
  return result;
}

export async function readMarkerSuggestions(
  image: string,
  references: string[],
) {
  const img = new Image();
  img.src = image;
  await img.decode();
  if (img.naturalWidth * img.naturalHeight > 16777216)
    throw Error("Image exceeds the OCR pixel limit");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw Error("Image processing unavailable");
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false,
    cacheMethod: "none",
  });
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  try {
    async function read(
      x: number,
      y: number,
      w: number,
      h: number,
      enhance: boolean,
    ): Promise<Word[]> {
      const scale = Math.min(enhance ? 2 : 1, 2400 / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = context!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
      if (enhance) {
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const p = frame.data;
        for (let i = 0; i < p.length; i += 4) {
          const gray = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
          const value = gray < 175 ? 0 : 255;
          p[i] = p[i + 1] = p[i + 2] = value;
        }
        ctx.putImageData(frame, 0, 0);
      }
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      return (data.blocks ?? []).flatMap((block) =>
        block.paragraphs.flatMap((paragraph) =>
          paragraph.lines.flatMap((line) =>
            line.words.map((word) => ({
              text: word.text,
              confidence: word.confidence,
              bbox: {
                x0: x + (word.bbox.x0 * w) / canvas.width,
                x1: x + (word.bbox.x1 * w) / canvas.width,
                y0: y + (word.bbox.y0 * h) / canvas.height,
                y1: y + (word.bbox.y1 * h) / canvas.height,
              },
            })),
          ),
        ),
      );
    }

    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const full = markerSuggestions(
      await read(0, 0, width, height, false),
      references,
      width,
      height,
    );
    if (Object.keys(full).length === references.length) return full;

    // Numeric-only, enlarged overlapping tiles recover small printed labels.
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      tessedit_char_whitelist: "0123456789.()[]",
    });
    const tiles: Record<string, Point>[] = [full];
    const w = Math.ceil(width * 0.56);
    const h = Math.ceil(height * 0.56);
    for (const y of [0, height - h]) {
      for (const x of [0, width - w]) {
        const words = await read(x, y, w, h, true);
        tiles.push(markerSuggestions(words, references, width, height));
      }
    }
    return mergeMarkerReads(tiles);
  } finally {
    canvas.width = canvas.height = 0;
    await worker.terminate().catch(() => undefined);
  }
}

type MarkerMapping = { item: string; points: (Point | null)[] };

export function pendingMarkerSuggestions(
  mappings: MarkerMapping[],
  suggestions: Record<string, Point>,
): string[] {
  return mappings
    .filter(
      (m) =>
        m.points.length === 1 &&
        m.points[0] === null &&
        Object.hasOwn(suggestions, m.item) &&
        Number.isFinite(suggestions[m.item].x) &&
        Number.isFinite(suggestions[m.item].y) &&
        suggestions[m.item].x >= 0 &&
        suggestions[m.item].x <= 100 &&
        suggestions[m.item].y >= 0 &&
        suggestions[m.item].y <= 100,
    )
    .map((m) => m.item);
}

export function applyMarkerSuggestions<T extends MarkerMapping>(
  mappings: T[],
  suggestions: Record<string, Point>,
  accepted: string[],
): T[] {
  const eligible = new Set(pendingMarkerSuggestions(mappings, suggestions));
  const selected = new Set(accepted);
  return mappings.map((m) =>
    eligible.has(m.item) && selected.has(m.item)
      ? { ...m, points: [suggestions[m.item]] }
      : m,
  );
}

export function nextPendingMarker(mappings: MarkerMapping[], start: number) {
  for (let offset = 0; offset < mappings.length; offset++) {
    const index = (start + offset) % mappings.length;
    const marker = mappings[index].points.indexOf(null);
    if (marker !== -1) return { index, marker };
  }
  return null;
}
