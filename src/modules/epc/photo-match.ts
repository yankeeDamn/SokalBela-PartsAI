import type { EpcMedia } from "./schema";
export type PhotoRow = {
  item: string;
  number: string;
  name: string;
  id?: string;
  blocked: boolean;
  canUpload: boolean;
  media: EpcMedia[];
};
export function photoStatus(row: PhotoRow) {
  if (!row.number.trim()) return "Missing printed number";
  if (row.blocked) return "Resolve identity";
  if (!row.id) return "Link master part";
  const active = row.media.filter((m) => !m.removed);
  const shown = active.find((m) => m.approved);
  if (!shown) return active.length ? "Awaiting approval" : "Missing photograph";
  if (shown.illustrative) return "Illustration shown";
  if (shown.quality_warning) return "Check sharpness";
  return "";
}
export function photoMatch(filename: string, rows: PhotoRow[]) {
  if (!/\.(jpe?g|webp|png)$/i.test(filename))
    return { error: "Choose JPEG, PNG or WebP" };
  const number = filename
    .slice(0, filename.lastIndexOf("."))
    .trim()
    .toLowerCase();
  const matches = rows.filter(
    (row) => number && row.number.trim().toLowerCase() === number,
  );
  const first = matches[0];
  if (!first) return { error: "No exact printed number" };
  if (
    matches.some(
      (r) =>
        r.blocked ||
        r.id !== first.id ||
        r.name.trim().toLowerCase() !== first.name.trim().toLowerCase(),
    )
  )
    return { error: "Ambiguous match" };
  if (!first.id || matches.some((r) => !r.canUpload))
    return { error: "Check master, permissions or reviewer" };
  return { target: first.id, name: first.name };
}
