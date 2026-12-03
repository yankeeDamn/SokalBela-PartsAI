import { describe, expect, it } from "vitest";
import {
  draftRows,
  parseCataloguePage,
  repeatedNumbers,
} from "./catalogue-rows";

const categories = ["Wheel hubs", "Brake drums"];
const details = {
  manufacturer: "Synthetic manufacturer",
  source_owner: "Synthetic author",
  document_reference: "fixture.pdf",
  permission_scope: "Test only",
};

describe("bulk catalogue review", () => {
  it("retains leading zeros, variant text and four source prices", () => {
    const text = [
      "Description and price headings",
      "1 Hub -0000123 100 110 120 142",
      "2 Brake Drum N/M -0000124 1,000 1100 1200 1416.00",
      "3 Hub without reference 100 110 120 142",
      "4 Incomplete -0000125 100 110",
      "TOTAL 1200 1320 1440 1700",
    ].join("\n");
    const { rows, unmatched } = parseCataloguePage(text, 2, categories);
    expect(rows).toHaveLength(3);
    expect(unmatched).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      number: "0000123",
      name: "Hub",
      category: "Wheel hubs",
      page: 2,
      prices: ["100", "110", "120", "142"],
      selected: false,
    });
    expect(rows[1].prices).toEqual(["1,000", "1100", "1200", "1416.00"]);
    expect(rows[1].name).toBe("Brake Drum N/M");
    expect(rows[2].number).toBe("");
  });

  it("keeps the complete printed reference when it contains punctuation", () => {
    const lines = [
      "1 Heavy-duty Hub -00-00123 1 2 3 4",
      "2 Hub -Ab/001.24_R LH 1 2 3 4",
      "3 Hub-000015 1 2 3 4",
      "4 Hub -ABC12 / 03 1 2 3 4",
    ];
    const { rows } = parseCataloguePage(lines.join("\n"), 1, categories);
    expect(rows.map((r) => r.number)).toEqual([
      "00-00123",
      "Ab/001.24_R",
      "000015",
      "",
    ]);
    expect(rows[0].name).toBe("Heavy-duty Hub");
    expect(rows[1].name).toBe("Hub LH");
  });

  it("flags repeated markings and blocks ambiguous selected rows", () => {
    const { rows } = parseCataloguePage(
      "1 Hub -0000123 1 2 3 4\n2 Hub -0000123 2 3 4 5",
      1,
      categories,
    );
    expect(repeatedNumbers(rows).has("0000123")).toBe(true);
    const selected = rows.map((row) => ({ ...row, selected: true }));
    expect(() =>
      draftRows(selected, details, [details.manufacturer], categories),
    ).toThrow(/repeated part numbers/);
  });

  it("validates master data and excludes private prices and raw text", () => {
    const { rows } = parseCataloguePage(
      "1 Hub -0000123 1 2 3 4",
      3,
      categories,
    );
    const selected = [{ ...rows[0], selected: true }];
    expect(() => draftRows(selected, details, [], categories)).toThrow(
      /registered manufacturer/,
    );
    expect(() =>
      draftRows(selected, details, [details.manufacturer], []),
    ).toThrow(/category/);
    expect(
      draftRows(selected, details, [details.manufacturer], categories),
    ).toEqual([
      {
        ...details,
        category: "Wheel hubs",
        original_part_number: "0000123",
        product_name: "Hub",
        page: "3",
      },
    ]);
  });
});
