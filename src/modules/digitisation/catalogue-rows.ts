import { normalizePartNumber } from "../search/normalize";

export type CatalogueRow = {
  id: string;
  page: number;
  source: string;
  number: string;
  name: string;
  category: string;
  prices: string[];
  selected: boolean;
};

const money = "(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\\.[0-9]+)?";
const priceColumns = Array(4).fill(money).join(")\\s+(");
const linePattern = new RegExp(
  "^\\s*\\d+\\s+(.+?)\\s+(" + priceColumns + ")\\s*$",
);
// Prefer the printed separator. A hyphen inside an identifier belongs to the
// original marking, as do slashes and decimal points.
const separatedMarking =
  /^(.+?)(?:\s+-\s*|-\s+)([a-z0-9]+(?:[-./_][a-z0-9]+)*)(?:\s+(.*))?$/i;
const attachedMarking = /^(.+?)-([a-z0-9]+(?:[-./_][a-z0-9]+)*)(?:\s+(.*))?$/i;

export function suggestedCategory(name: string, categories: string[]) {
  const rules: [RegExp, string][] = [
    [/^(?:wheel )?hub$/i, "Wheel hubs"],
    [/^brake drum\b/i, "Brake drums"],
    [/^bearing\b/i, "Wheel bearings"],
    [/^brake chamber\b/i, "Brake chambers"],
    [/^brake shoe assembly\b/i, "Brake shoes"],
    [/^leaf spring assembly\b/i, "Leaf springs"],
  ];
  const match = rules.find(([pattern]) => pattern.test(name));
  return match && categories.includes(match[1]) ? match[1] : "";
}

export function parseCataloguePage(
  text: string,
  page: number,
  categories: string[],
) {
  const rows: CatalogueRow[] = [];
  const unmatched: string[] = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const source = raw.trim();
    if (!source) continue;
    const match = linePattern.exec(source);
    if (!match) {
      unmatched.push(source);
      continue;
    }
    const [, description, ...prices] = match;
    const separated = /\s-|-[\s]/.test(description);
    const part = (separated ? separatedMarking : attachedMarking).exec(
      description,
    );
    const number =
      part &&
      /\d/.test(part[2]) &&
      normalizePartNumber(part[2]).length >= 5 &&
      !/^[-./_]/.test(part[3] ?? "")
        ? part[2]
        : "";
    const name =
      part && number
        ? [part[1], part[3]].filter(Boolean).join(" ").trim()
        : description;
    rows.push({
      id: page + ":" + index,
      page,
      source,
      number,
      name,
      category: suggestedCategory(name, categories),
      prices,
      selected: false,
    });
  }
  return { rows, unmatched };
}

export function repeatedNumbers(rows: CatalogueRow[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = normalizePartNumber(row.number);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const repeated = [...counts].filter(([, count]) => count > 1);
  return new Set(repeated.map(([key]) => key));
}

export function completeRow(row: CatalogueRow, categories: string[]) {
  return Boolean(
    row.name.trim() &&
    row.name.trim().length <= 160 &&
    row.number.trim().length <= 160 &&
    normalizePartNumber(row.number) &&
    categories.includes(row.category),
  );
}

export function draftRows(
  rows: CatalogueRow[],
  details: {
    manufacturer: string;
    source_owner: string;
    document_reference: string;
    permission_scope: string;
  },
  manufacturers: string[],
  categories: string[],
) {
  const selected = rows.filter((row) => row.selected);
  if (!selected.length || selected.length > 250)
    throw Error("Select between 1 and 250 rows.");
  if (!manufacturers.includes(details.manufacturer))
    throw Error("Select a registered manufacturer.");
  if (
    !details.source_owner.trim() ||
    !details.document_reference.trim() ||
    !details.permission_scope.trim()
  )
    throw Error("Confirm the document, owner and permission.");
  const source = details.source_owner + " / " + details.document_reference;
  if (source.length > 1180 || details.permission_scope.length > 1200)
    throw Error("Shorten the source reference or permission.");
  if (selected.some((row) => !completeRow(row, categories)))
    throw Error("Check the selected part name, number and category.");
  if (repeatedNumbers(selected).size)
    throw Error("Resolve repeated part numbers before queuing.");
  return selected.map((row) => ({
    ...details,
    category: row.category,
    original_part_number: row.number.trim(),
    product_name: row.name.trim(),
    page: String(row.page),
  }));
}
