type Point = { x: number; y: number };
type Word = {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
};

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
    const matches = words.filter((word) => word.text.trim() === reference);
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
  const scale = Math.min(
    1,
    2400 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw Error("Image processing unavailable");
  context.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false,
    cacheMethod: "none",
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    const words = (data.blocks ?? []).flatMap((block) =>
      block.paragraphs.flatMap((paragraph) =>
        paragraph.lines.flatMap((line) => line.words),
      ),
    );
    return markerSuggestions(words, references, canvas.width, canvas.height);
  } finally {
    canvas.width = canvas.height = 0;
    await worker.terminate().catch(() => undefined);
  }
}
