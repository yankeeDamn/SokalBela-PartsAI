import { cp, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const output = "public/ocr";
await mkdir(output, { recursive: true });
await cp(
  "node_modules/tesseract.js/dist/worker.min.js",
  join(output, "worker.min.js"),
);
for (const name of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
  await cp(join("node_modules/pdfjs-dist/build", name), join(output, name));
}
await cp("node_modules/pdfjs-dist/LICENSE", join(output, "PDFJS-LICENSE.txt"));
const core = "node_modules/tesseract.js-core";
for (const file of await readdir(core)) {
  if (/\.wasm(?:\.js)?$/.test(file)) {
    await cp(join(core, file), join(output, file));
  }
}
const language = "node_modules/@tesseract.js-data/eng";
const files = await readdir(language, { recursive: true });
const model =
  files.find(
    (file) => file.endsWith("eng.traineddata.gz") && file.includes("best_int"),
  ) ?? files.find((file) => file.endsWith("eng.traineddata.gz"));
if (!model) throw new Error("Local English OCR model is unavailable");
await cp(join(language, model), join(output, "eng.traineddata.gz"));
for (const size of [192, 512]) {
  await sharp("src/app/icon.svg")
    .resize(size, size)
    .png()
    .toFile(join(output, "icon-" + size + ".png"));
}
