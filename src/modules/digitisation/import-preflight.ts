import { normalizePartNumber } from "../search/normalize";

export const requiredColumns = [
  "manufacturer",
  "category",
  "original_part_number",
  "product_name",
  "source_owner",
  "document_reference",
  "permission_scope",
];

export const optionalColumns = [
  "alias",
  "page",
  "specification_name",
  "specification_value",
  "unit",
];

export function mappedImportRows(
  grid: string[][],
  mapping: Record<string, string>,
  nonTextCells: boolean[][],
) {
  const [headers, ...values] = grid;
  const selected = requiredColumns.map((key) => mapping[key]);
  if (
    selected.some((header) => !headers.includes(header)) ||
    new Set(selected).size !== selected.length
  )
    throw Error("Map each required field to a distinct source column.");
  const numberIndex = headers.indexOf(mapping.original_part_number);
  const seen = new Set<string>();
  return values.map((cells, index) => {
    const fail = (message: string): never => {
      throw Error("Row " + (index + 2) + ": " + message);
    };
    if (nonTextCells[index]?.[numberIndex])
      fail("Format part numbers as text in Excel before importing.");
    const row = Object.fromEntries(
      [...requiredColumns, ...optionalColumns].map((key) => [
        key,
        (cells[headers.indexOf(mapping[key] ?? key)] ?? "").trim(),
      ]),
    );
    if (requiredColumns.some((key) => !row[key]))
      fail("All required fields must be filled.");
    const number = normalizePartNumber(row.original_part_number);
    if (!number) fail("Enter a valid part marking.");
    if (
      row.original_part_number.length > 160 ||
      row.product_name.length > 160 ||
      row.alias.length > 500 ||
      Object.values(row).some((value) => value.length > 1200) ||
      [row.source_owner, row.document_reference, row.page]
        .filter(Boolean)
        .join(" / ").length > 1200
    )
      fail("Shorten the marking, name or source reference.");
    const identity = row.manufacturer.toLowerCase() + ":" + number;
    if (seen.has(identity)) fail("Repeated manufacturer and part marking.");
    seen.add(identity);
    return row;
  });
}
