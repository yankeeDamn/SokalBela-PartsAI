import { epcItem, epcItems, epcPoint } from "./schema";

const draftItem = epcItem.extend({
  points: epcPoint.nullable().array().length(1),
});

export function diagramRows(text: string) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 1 || lines.length > 250)
    throw Error("Enter between 1 and 250 component rows.");
  const items = lines.map((line, index) => {
    const columns = line.split("\t");
    if (columns.length < 3 || columns.length > 5)
      throw Error("Check tab-separated columns in row " + (index + 1));
    const [item, number, name, x = "", y = ""] = columns;
    if (Boolean(x.trim()) !== Boolean(y.trim()))
      throw Error("Enter both coordinates or neither in row " + (index + 1));
    return draftItem.parse({
      item,
      number,
      name,
      quantity: null,
      wear: false,
      points: [x.trim() ? { x: Number(x), y: Number(y) } : null],
    });
  });
  if (new Set(items.map((i) => i.item)).size !== items.length)
    throw Error("Item references must be unique.");
  return items;
}

export function completedDiagramRows(text: string) {
  const items = diagramRows(text);
  if (items.some((i) => i.points[0] === null))
    throw Error("Review and complete every marker position before creating.");
  return epcItems.parse(items);
}

export function applyInitialSuggestions(
  text: string,
  suggestions: Record<string, { x: number; y: number }>,
) {
  const items = diagramRows(text);
  return items
    .map((item) => {
      const point =
        item.points[0] ??
        (Object.hasOwn(suggestions, item.item)
          ? epcPoint.parse(suggestions[item.item])
          : null);
      return [
        item.item,
        item.number,
        item.name,
        point?.x ?? "",
        point?.y ?? "",
      ].join("\t");
    })
    .join("\n");
}

export function spreadsheetDiagramRows(grid: unknown[][]) {
  const expected = ["item", "part_number", "name", "x", "y"];
  if (grid.length < 2 || grid.length > 251)
    throw Error("Use one header row and 1–250 component rows.");
  const headers = grid[0].map((cell) =>
    String(cell ?? "")
      .trim()
      .toLowerCase(),
  );
  if (
    (headers.length !== 3 && headers.length !== 5) ||
    headers.some((header, index) => header !== expected[index])
  )
    throw Error("Use headers item, part_number, name, optionally x and y.");
  const text = grid
    .slice(1)
    .map((row) => {
      if (
        row.length > headers.length ||
        row.some(
          (cell, index) =>
            cell != null &&
            ((index < 3 && typeof cell !== "string") ||
              /[\t\r\n]/.test(String(cell))),
        )
      )
        throw Error("Use plain text item, part number and name cells.");
      return Array.from({ length: headers.length }, (_, index) =>
        String(row[index] ?? ""),
      ).join("\t");
    })
    .join("\n");
  diagramRows(text);
  return text;
}
