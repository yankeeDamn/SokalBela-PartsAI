import { describe, expect, it } from "vitest";
import {
  applyInitialSuggestions,
  completedDiagramRows,
  diagramRows,
  pdfComponentCandidates,
  spreadsheetDiagramRows,
} from "./initial-rows";

describe("initial assembly rows", () => {
  it("allows incomplete rows but blocks creation until all positions exist", () => {
    const rows = "1\t0012\tHub\t0\t30\n2\t0023\tSeal";
    expect(diagramRows(rows)[1].points).toEqual([null]);
    expect(() => completedDiagramRows(rows)).toThrow();
    const mapped = applyInitialSuggestions(rows, {
      "1": { x: 90, y: 90 },
      "2": { x: 40, y: 60 },
    });
    const items = completedDiagramRows(mapped);
    expect(items[0].number).toBe("0012");
    expect(items[0].points).toEqual([{ x: 0, y: 30 }]);
    expect(items[1].points).toEqual([{ x: 40, y: 60 }]);
  });

  it("rejects duplicate references and incomplete coordinate pairs", () => {
    expect(() => diagramRows("1\tA\tHub\n1\tB\tSeal")).toThrow();
    expect(() => diagramRows("1\tA\tHub\t20")).toThrow();
  });

  it("imports exact spreadsheet headers and preserves text identifiers", () => {
    const headers = ["item", "part_number", "name"];
    expect(spreadsheetDiagramRows([headers, ["1.1", "0012", "Hub"]])).toBe(
      "1.1\t0012\tHub",
    );
    expect(() =>
      spreadsheetDiagramRows([headers, ["1.1", 12, "Hub"]]),
    ).toThrow();
    expect(() =>
      spreadsheetDiagramRows([
        ["name", "item", "part_number"],
        ["A", "B", "C"],
      ]),
    ).toThrow();
  });
});

describe("PDF component candidates", () => {
  it("keeps exact identifiers and rejects ambiguous or repeated references", () => {
    const result = pdfComponentCandidates(
      [
        "1  AX-001  Wheel hub",
        "2  00025  Oil seal",
        "2  00026  Bearing",
        "3 A001 Brake drum",
        "Item  Part number  Description",
      ].join("\n"),
    );
    expect(result.rows).toBe("1\tAX-001\tWheel hub");
    expect(result.unmatched).toHaveLength(4);
    expect(diagramRows(result.rows)[0].points).toEqual([null]);
  });
});
