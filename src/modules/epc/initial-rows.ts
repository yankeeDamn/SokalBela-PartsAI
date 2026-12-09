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
    if (columns.length < 3 || columns.length > 6)
      throw Error("Check tab-separated columns in row " + (index + 1));
    const [item, number, name, x = "", y = "", quantity = ""] = columns;
    if (quantity.trim() && !/^\d+$/.test(quantity.trim()))
      throw Error("Enter a whole quantity in row " + (index + 1));
    if (Boolean(x.trim()) !== Boolean(y.trim()))
      throw Error("Enter both coordinates or neither in row " + (index + 1));
    return draftItem.parse({
      item,
      number,
      name,
      quantity: quantity.trim() ? Number(quantity) : null,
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
        ...(item.quantity === null ? [] : [item.quantity]),
      ].join("\t");
    })
    .join("\n");
}

export function spreadsheetDiagramRows(grid: unknown[][]) {
  const expected = ["item", "part_number", "name", "x", "y", "quantity"];
  if (grid.length < 2 || grid.length > 251)
    throw Error("Use one header row and 1–250 component rows.");
  const headers = grid[0].map((cell) =>
    String(cell ?? "")
      .trim()
      .toLowerCase(),
  );
  if (
    ![3, 5, 6].includes(headers.length) ||
    headers.some((header, index) => header !== expected[index])
  )
    throw Error(
      "Use headers item, part_number, name, optionally x and y, then quantity.",
    );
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

// Only suggest rows with an explicit column separator. Free-form OCR text,
// repeated references and malformed records must be reviewed manually.
export function pdfComponentCandidates(text: string) {
  const candidates: { item: string; row: string }[] = [];
  const unmatched: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const columns = line.split(/\t+| {2,}/);
    const [item, number, name, quantity] = columns;
    if (
      ![3, 4].includes(columns.length) ||
      (columns.length === 4 && !/^\d+$/.test(quantity)) ||
      !/^\d+(?:\.\d+)*$/.test(item) ||
      !/^[A-Za-z0-9][A-Za-z0-9./_-]*$/.test(number) ||
      !/\d/.test(number) ||
      !/[A-Za-z]/.test(name)
    ) {
      unmatched.push(line);
      continue;
    }
    const row = [
      item,
      number,
      name,
      ...(quantity ? ["", "", quantity] : []),
    ].join("\t");
    try {
      diagramRows(row);
      candidates.push({ item, row });
    } catch {
      unmatched.push(line);
    }
  }
  const counts = new Map<string, number>();
  for (const { item } of candidates)
    counts.set(item, (counts.get(item) ?? 0) + 1);
  const rows = candidates.filter(({ item, row }) => {
    if (counts.get(item) === 1) return true;
    unmatched.push(row);
    return false;
  });
  if (rows.length > 250)
    throw Error("Choose a smaller table section (maximum 250 rows).");
  return { rows: rows.map(({ row }) => row).join("\n"), unmatched };
}
