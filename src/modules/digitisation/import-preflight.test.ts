import { describe, expect, it } from "vitest";
import { mappedImportRows, requiredColumns } from "./import-preflight";

const headers = requiredColumns.map((key) =>
  key === "original_part_number" ? "Reference" : key,
);
const mapping = Object.fromEntries(
  requiredColumns.map((key, index) => [key, headers[index]]),
);
const values = ["Fixture", "Hub", "001-A", "Hub", "Owner", "PDF", "Test"];

describe("mapped spreadsheet import", () => {
  it("keeps printed markings and excludes unrecognized price columns", () => {
    const rows = mappedImportRows(
      [
        [...headers, "Private price"],
        [...values, "500"],
      ],
      mapping,
      [],
    );
    expect(rows[0].original_part_number).toBe("001-A");
    expect(rows[0]).not.toHaveProperty("Private price");
    expect(rows[0]).not.toHaveProperty("Reference");
  });

  it("blocks non-text markings even with custom column names", () => {
    expect(() =>
      mappedImportRows([headers, values], mapping, [[false, false, true]]),
    ).toThrow(/Format part numbers as text/);
  });

  it("blocks duplicate mappings, missing values and repeated identities", () => {
    expect(() =>
      mappedImportRows(
        [headers, values],
        { ...mapping, category: mapping.manufacturer },
        [],
      ),
    ).toThrow(/distinct/);
    expect(() =>
      mappedImportRows([headers, values, values], mapping, []),
    ).toThrow(/Repeated/);
    expect(() =>
      mappedImportRows([headers, values.slice(0, 6)], mapping, []),
    ).toThrow(/required fields/);
  });
});
