import { z } from "zod";
import { epcRegion, type EpcItem } from "./schema";

const cropPackage = z
  .object({
    assemblyId: z.uuid(),
    imageSha256: z.string().regex(/^[a-f0-9]{64}$/),
    regions: z
      .array(
        z
          .object({
            item: z.string().min(1).max(30),
            number: z.string().max(160),
            region: epcRegion,
            note: z.string().max(300).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(250),
  })
  .strict();

export function readCropPackage(
  text: string,
  assemblyId: string,
  imageSha256: string,
  items: EpcItem[],
) {
  if (text.length > 200000) throw Error("Crop package exceeds 200 KB");
  const data = cropPackage.parse(JSON.parse(text));
  if (data.assemblyId !== assemblyId || data.imageSha256 !== imageSha256)
    throw Error("Crop package belongs to a different assembly or image");
  const byItem = new Map(items.map((item) => [item.item, item]));
  const seen = new Set<string>();
  const suggestions: Record<
    string,
    NonNullable<EpcItem["region"]>
  > = Object.create(null);
  const notes: Record<string, string> = Object.create(null);
  let skipped = 0;
  for (const entry of data.regions) {
    const item = byItem.get(entry.item);
    if (!item || item.number !== entry.number || seen.has(entry.item))
      throw Error("Unknown, mismatched or duplicate component reference");
    seen.add(entry.item);
    if (item.region) {
      skipped++;
      continue;
    }
    suggestions[entry.item] = entry.region;
    if (entry.note) notes[entry.item] = entry.note;
  }
  return { suggestions, notes, skipped };
}
