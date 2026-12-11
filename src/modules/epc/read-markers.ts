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

// Keep conflicting observations even when one OCR pass sees duplicate labels.
// Otherwise a later tile can incorrectly turn an ambiguous label into a match.
export function markerSuggestionsAcrossReads(
  passes: Word[][],
  references: string[],
  width: number,
  height: number,
): Record<string, Point> {
  const result: Record<string, Point> = {};
  if (width <= 0 || height <= 0) return result;
  for (const reference of references) {
    if (!/^\d+(?:\.\d+)*$/.test(reference)) continue;
    const matches = passes
      .flat()
      .filter((word) => normalizeMarkerLabel(word.text) === reference)
      .map((word) => ({
        confidence: word.confidence,
        x: ((word.bbox.x0 + word.bbox.x1) / 2 / width) * 100,
        y: ((word.bbox.y0 + word.bbox.y1) / 2 / height) * 100,
      }))
      .filter(
        (p) =>
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          p.x >= 0 &&
          p.x <= 100 &&
          p.y >= 0 &&
          p.y <= 100,
      );
    const best = matches.sort((a, b) => b.confidence - a.confidence)[0];
    if (
      best &&
      best.confidence >= 75 &&
      matches.every((p) => Math.hypot(p.x - best.x, p.y - best.y) <= 1.5)
    )
      result[reference] = { x: best.x, y: best.y };
  }
  return result;
}

// Separate spatial occurrences of a printed label. Each proposed occurrence
// needs independent OCR-pass corroboration. Never resolve an ambiguous cluster
// by silently choosing its strongest member.
export function repeatedMarkerCandidates(
  passes: Word[][],
  references: string[],
  width: number,
  height: number,
): Record<string, Point[]> {
  const result: Record<string, Point[]> = {};
  if (width <= 0 || height <= 0) return result;
  for (const reference of references) {
    if (!/^\d+(?:\.\d+)*$/.test(reference)) continue;
    const observations = passes
      .flatMap((words, pass) =>
        words
          .filter((w) => normalizeMarkerLabel(w.text) === reference)
          .map((w) => ({
            pass,
            confidence: w.confidence,
            x: ((w.bbox.x0 + w.bbox.x1) / 2 / width) * 100,
            y: ((w.bbox.y0 + w.bbox.y1) / 2 / height) * 100,
          })),
      )
      .filter(
        (p) =>
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          p.x >= 0 &&
          p.x <= 100 &&
          p.y >= 0 &&
          p.y <= 100,
      )
      .sort((a, b) => b.confidence - a.confidence);
    const groups: (typeof observations)[] = [];
    let ambiguous = false;
    for (const point of observations) {
      const nearby = groups.filter((group) =>
        group.some((p) => Math.hypot(p.x - point.x, p.y - point.y) <= 1.5),
      );
      if (
        nearby.length > 1 ||
        nearby.some((group) =>
          group.some((p) => Math.hypot(p.x - point.x, p.y - point.y) > 1.5),
        )
      ) {
        ambiguous = true;
        break;
      }
      if (nearby.length) nearby[0].push(point);
      else groups.push([point]);
    }
    if (
      ambiguous ||
      groups.length < 2 ||
      groups.length > 10 ||
      groups.some(
        (group) =>
          new Set(group.filter((p) => p.confidence >= 75).map((p) => p.pass))
            .size < 2,
      )
    )
      continue;
    result[reference] = groups
      .map(([best]) => ({ x: best.x, y: best.y }))
      .sort((a, b) => a.y - b.y || a.x - b.x);
  }
  return result;
}

// Recognize repeated, aligned item-number cells next to a part number and
// description. Exclude only corroborated table cells, not a guessed page area.
export function tableReferenceCells(
  words: Word[],
  width: number,
  height: number,
) {
  const rows: { item: Word; part: Word }[] = [];
  if (width <= 0 || height <= 0 || words.length > 10000) return [];
  const readable = words.filter(
    (w) =>
      w.confidence >= 65 &&
      Object.values(w.bbox).every(Number.isFinite) &&
      w.bbox.x1 > w.bbox.x0 &&
      w.bbox.y1 > w.bbox.y0,
  );
  const centerY = (w: Word) => (w.bbox.y0 + w.bbox.y1) / 2;
  for (const item of readable) {
    if (!/^\d+(?:\.\d+)*$/.test(item.text.trim())) continue;
    const h = item.bbox.y1 - item.bbox.y0;
    if (h > height * 0.035) continue;
    const neighbors = readable
      .filter(
        (w) =>
          w.bbox.x0 >= item.bbox.x1 &&
          w.bbox.x0 - item.bbox.x1 <= width * 0.3 &&
          Math.abs(centerY(w) - centerY(item)) <= h * 0.5,
      )
      .sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const [part, description] = neighbors;
    if (
      part &&
      description &&
      /^[A-Za-z0-9][A-Za-z0-9./_-]*$/.test(part.text) &&
      /\d/.test(part.text) &&
      /[A-Za-z]{2}/.test(description.text)
    )
      rows.push({ item, part });
  }
  return rows
    .filter(({ item, part }) => {
      const aligned = rows.filter(
        (r) =>
          Math.abs(r.item.bbox.x0 - item.bbox.x0) <= width * 0.012 &&
          Math.abs(r.part.bbox.x0 - part.bbox.x0) <= width * 0.02 &&
          Math.abs(centerY(r.item) - centerY(item)) <= height * 0.2,
      );
      const distinct = new Set(
        aligned.map((r) =>
          Math.round(centerY(r.item) / Math.max(1, height * 0.003)),
        ),
      );
      return distinct.size >= 4;
    })
    .map(({ item }) => item.bbox);
}

export function excludeTableReferences(
  passes: Word[][],
  width: number,
  height: number,
) {
  const cells = tableReferenceCells(passes[0] ?? [], width, height);
  return {
    cells: cells.length,
    passes: passes.map((words) =>
      words.filter((word) => {
        const x = (word.bbox.x0 + word.bbox.x1) / 2;
        const y = (word.bbox.y0 + word.bbox.y1) / 2;
        return !cells.some(
          (box) =>
            x >= box.x0 - width * 0.003 &&
            x <= box.x1 + width * 0.003 &&
            y >= box.y0 - height * 0.002 &&
            y <= box.y1 + height * 0.002,
        );
      }),
    ),
  };
}

export type ScanMargins = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export function markerScanBounds(
  width: number,
  height: number,
  margins: ScanMargins,
) {
  if (
    Object.values(margins).some(
      (n) => !Number.isFinite(n) || n < 0 || n > 90,
    ) ||
    margins.left + margins.right >= 95 ||
    margins.top + margins.bottom >= 95
  )
    throw Error("Leave at least 5% of the image in the OCR scan area");
  const x = Math.floor((width * margins.left) / 100);
  const y = Math.floor((height * margins.top) / 100);
  const w = Math.ceil((width * (100 - margins.right)) / 100) - x;
  const h = Math.ceil((height * (100 - margins.bottom)) / 100) - y;
  return { x, y, w, h };
}

export async function readMarkerSuggestions(
  image: string,
  references: string[],
  margins: ScanMargins = { left: 0, top: 0, right: 0, bottom: 0 },
  ignoreTable = true,
  onTableCells?: (count: number) => void,
  onRepeated?: (candidates: Record<string, Point[]>) => void,
) {
  const img = new Image();
  img.src = image;
  await img.decode();
  if (img.naturalWidth * img.naturalHeight > 16777216)
    throw Error("Image exceeds the OCR pixel limit");
  const bounds = markerScanBounds(img.naturalWidth, img.naturalHeight, margins);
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
    const full = await read(bounds.x, bounds.y, bounds.w, bounds.h, false);

    // Numeric-only, enlarged overlapping tiles recover small printed labels.
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      tessedit_char_whitelist: "0123456789.()[]",
    });
    const tiles: Word[][] = [full];
    const w = Math.ceil(bounds.w * 0.56);
    const h = Math.ceil(bounds.h * 0.56);
    for (const y of [bounds.y, bounds.y + bounds.h - h]) {
      for (const x of [bounds.x, bounds.x + bounds.w - w]) {
        tiles.push(await read(x, y, w, h, true));
      }
    }
    const filtered = ignoreTable
      ? excludeTableReferences(tiles, width, height)
      : { cells: 0, passes: tiles };
    onTableCells?.(filtered.cells);
    if (onRepeated)
      onRepeated(
        repeatedMarkerCandidates(filtered.passes, references, width, height),
      );
    return markerSuggestionsAcrossReads(
      filtered.passes,
      references,
      width,
      height,
    );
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

// Replacement drafts retain the original number of marker slots. A repeated
// group is eligible only if every slot is empty and the counts match.
export function pendingRepeatedMarkers(
  mappings: MarkerMapping[],
  candidates: Record<string, Point[]>,
): string[] {
  return mappings
    .filter((m) => {
      const points = Object.hasOwn(candidates, m.item)
        ? candidates[m.item]
        : [];
      return (
        m.points.length > 1 &&
        m.points.length <= 10 &&
        m.points.every((p) => p === null) &&
        points.length === m.points.length &&
        points.every(
          (p, index) =>
            Number.isFinite(p.x) &&
            Number.isFinite(p.y) &&
            p.x >= 0 &&
            p.x <= 100 &&
            p.y >= 0 &&
            p.y <= 100 &&
            points.every(
              (q, other) =>
                other === index || Math.hypot(p.x - q.x, p.y - q.y) > 1.5,
            ),
        )
      );
    })
    .map((m) => m.item);
}

export function applyRepeatedMarkers<T extends MarkerMapping>(
  mappings: T[],
  candidates: Record<string, Point[]>,
  accepted: string[],
): T[] {
  const eligible = new Set(pendingRepeatedMarkers(mappings, candidates));
  const selected = new Set(accepted);
  return mappings.map((m) =>
    eligible.has(m.item) && selected.has(m.item)
      ? { ...m, points: candidates[m.item].map((p) => ({ ...p })) }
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
