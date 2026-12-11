import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import { pdfTableText, type PdfTextCell } from "../epc/pdf-table-text";

export const textLimit = 12_000;
const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export function isPdf(file: File) {
  return (
    file.type === "application/pdf" || (!file.type && /\.pdf$/i.test(file.name))
  );
}

export async function readMarkings(image: File | HTMLCanvasElement) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false,
    cacheMethod: "none",
  });
  try {
    const { data } = await worker.recognize(image);
    return { text: data.text, confidence: data.confidence };
  } finally {
    await worker.terminate().catch(() => undefined);
  }
}

async function openPdfPage(file: File, requestedPage: number) {
  if (!isPdf(file)) throw Error("Choose a PDF document.");
  if (file.size > 12_000_000) throw Error("Choose a PDF up to 12 MB.");
  if (!Number.isSafeInteger(requestedPage) || requestedPage < 1)
    throw Error("Enter a positive page number.");
  if (!(await file.slice(0, 5).text()).startsWith("%PDF-"))
    throw Error("Choose a valid PDF document.");
  const modulePath = "/ocr/pdf.min.mjs";
  const pdf: typeof import("pdfjs-dist") = await import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ modulePath
  );
  pdf.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  const loading: PDFDocumentLoadingTask = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useWorkerFetch: false,
    useWasm: false,
    enableXfa: false,
    stopAtErrors: true,
    maxImageSize: 16_000_000,
    canvasMaxAreaInBytes: 16_000_000,
  });
  try {
    const doc = await loading.promise;
    if (requestedPage > doc.numPages)
      throw Error(
        `This PDF has ${doc.numPages} pages. Select a page in that range.`,
      );
    const page = await doc.getPage(requestedPage);
    return { loading, pdf, page, pages: doc.numPages };
  } catch (error) {
    await loading.destroy();
    if (error instanceof Error && error.name === "PasswordException")
      throw Error(
        "This PDF is password protected. Choose an authorized readable copy or enter the fields manually.",
      );
    throw error;
  }
}

export async function readSourcePage(
  file: File,
  requestedPage: number,
  preserveColumns = false,
) {
  if (!isPdf(file)) {
    if (!imageTypes.includes(file.type) || file.size > 3_000_000)
      throw Error("Choose a PNG, JPEG or WebP image up to 3 MB.");
    const bitmap = await createImageBitmap(file);
    const pixels = bitmap.width * bitmap.height;
    bitmap.close();
    if (pixels > 16_000_000) throw Error("Image exceeds 16 megapixels.");
    return { ...(await readMarkings(file)), pages: 1 };
  }
  const { loading, pdf, page, pages } = await openPdfPage(file, requestedPage);
  try {
    const reader = page.streamTextContent().getReader();
    let text = "";
    const cells: PdfTextCell[] = [];
    let geometrySupported = true;
    try {
      while (text.length <= textLimit) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if ("str" in item) {
            text +=
              item.str.slice(0, textLimit + 1 - text.length) +
              (item.hasEOL ? "\n" : " ");
            if (preserveColumns && item.str.trim()) {
              const [a, b, c, d, x, y] = item.transform;
              if (
                b !== 0 ||
                c !== 0 ||
                a <= 0 ||
                d <= 0 ||
                item.dir !== "ltr" ||
                cells.length >= 6000
              )
                geometrySupported = false;
              else
                cells.push({
                  text: item.str,
                  x,
                  y: -y,
                  width: item.width,
                  height: item.height,
                });
            }
          }
          if (text.length > textLimit) break;
        }
      }
    } finally {
      await reader.cancel();
      reader.releaseLock();
    }
    if (text.trim()) {
      if (preserveColumns && text.length > textLimit)
        throw Error(
          "Table text exceeds the review limit. Use a smaller source page.",
        );
      const structured =
        preserveColumns && geometrySupported ? pdfTableText(cells) : "";
      if (structured.length > textLimit)
        throw Error("Table text exceeds the review limit.");
      return { text: structured || text, pages, confidence: null };
    }
    const initial = page.getViewport({ scale: 1 });
    const maxDimension = Math.max(initial.width, initial.height);
    if (!Number.isFinite(maxDimension) || maxDimension <= 0)
      throw Error("Unsupported PDF page dimensions.");
    const viewport = page.getViewport({
      scale: Math.min(2.5, 2000 / maxDimension),
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    try {
      await page.render({
        canvas,
        viewport,
        annotationMode: pdf.AnnotationMode.DISABLE,
      }).promise;
      return { ...(await readMarkings(canvas)), pages };
    } finally {
      canvas.width = canvas.height = 0;
    }
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException")
      throw Error(
        "This PDF is password protected. Choose an authorized readable copy or enter the fields manually.",
      );
    throw error;
  } finally {
    await loading.destroy();
  }
}

// Render one authorized page locally; the PDF itself is never uploaded.
export async function renderDiagramPage(file: File, requestedPage: number) {
  const { loading, pdf, page, pages } = await openPdfPage(file, requestedPage);
  const canvas = document.createElement("canvas");
  try {
    const original = page.getViewport({ scale: 1 });
    const dimension = Math.max(original.width, original.height);
    if (!Number.isFinite(dimension) || dimension <= 0)
      throw Error("Unsupported PDF page dimensions.");
    const viewport = page.getViewport({
      scale: Math.min(4, 3200 / dimension),
    });
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    await page.render({
      canvas,
      viewport,
      annotationMode: pdf.AnnotationMode.DISABLE,
    }).promise;
    const image = canvas.toDataURL("image/webp", 0.94);
    if (!image.startsWith("data:image/webp;base64,") || image.length > 6666680)
      throw Error("Rendered page exceeds the 5 MB diagram limit.");
    return { image, pages };
  } finally {
    canvas.width = canvas.height = 0;
    await loading.destroy();
  }
}
