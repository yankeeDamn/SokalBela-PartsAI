import { describe, expect, it } from "vitest";
import {
  applyInitialSuggestions,
  completedDiagramRows,
  diagramRows,
  pdfComponentCandidates,
  spreadsheetDiagramRows,
} from "./initial-rows";
import { pdfTableText } from "./pdf-table-text";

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

describe("positioned PDF table rows", () => {
  it("recovers explicit column gaps and retains quantity during mapping", () => {
    const cell = (text: string, x: number, width: number) => ({
      text,
      x,
      y: 100,
      width,
      height: 10,
    });
    const text = pdfTableText([
      cell("3", 300, 5),
      cell("hub", 180, 15),
      cell("00123", 60, 25),
      cell("Wheel", 150, 25),
      cell("1.1", 10, 15),
    ]);
    expect(text).toBe("1.1\t00123\tWheel hub\t3");
    const result = pdfComponentCandidates(text);
    expect(result.unmatched).toEqual([]);
    const items = completedDiagramRows(
      applyInitialSuggestions(result.rows, { "1.1": { x: 20, y: 40 } }),
    );
    expect(items[0]).toMatchObject({
      item: "1.1",
      number: "00123",
      name: "Wheel hub",
      quantity: 3,
    });
  });

  it("rejects uncertain quantities and adjacent table columns", () => {
    const result = pdfComponentCandidates(
      [
        "1\tA001\tHub\t2-3",
        "2\tA002\tSeal\t0",
        "3\tA003\tBearing\t2\t4\tA004\tDrum\t1",
        "5\tA005\tWasher",
      ].join("\n"),
    );
    expect(result.unmatched).toHaveLength(3);
    expect(diagramRows(result.rows)[0].quantity).toBeNull();
  });
});

describe("explicit remarks columns", () => {
  it("preserves printed notes without mixing them into component names", () => {
    const result = pdfComponentCandidates(
      [
        "Sr. No.\tDrg./Part No.\tPart Description\tQty./Mono Kit\tRemarks",
        "1\t00012\tBolt\t2\tFor bracket assembly",
        "2\t00013\tSeal\t1",
      ].join("\n"),
    );
    expect(result.unmatched).toEqual([]);
    const mapped = applyInitialSuggestions(result.rows, {
      "1": { x: 20, y: 30 },
      "2": { x: 40, y: 50 },
    });
    expect(completedDiagramRows(mapped)[0]).toMatchObject({
      item: "1",
      number: "00012",
      name: "Bolt",
      quantity: 2,
      note: "For bracket assembly",
    });
    expect(completedDiagramRows(mapped)[1].note).toBe("");
  });

  it("does not interpret unknown extra columns or wrapped text as remarks", () => {
    const result = pdfComponentCandidates(
      [
        "1\tA001\tBolt\t2\tunknown",
        "2\tA002\t3",
        "Continuation of a description",
      ].join("\n"),
    );
    expect(result.rows).toBe("");
    expect(result.unmatched).toHaveLength(3);
  });

  it("retains a private note even if quantity is unknown", () => {
    const text = "1\t0012\tHub\t\t\t\tCheck source";
    expect(
      completedDiagramRows(
        applyInitialSuggestions(text, { "1": { x: 5, y: 5 } }),
      )[0],
    ).toMatchObject({ quantity: null, note: "Check source" });
  });
});

describe("initial repeated marker review", () => {
  it("preserves multiple reviewed coordinates, quantities and private notes", () => {
    const points = [
      { x: 10, y: 20 },
      { x: 60, y: 70 },
    ];
    const rows = "1\t0012\tBolt\t\t\t8\tCheck source\n2\t0013\tSeal";
    const mapped = applyInitialSuggestions(rows, {}, { "1": points });
    const completed = completedDiagramRows(
      applyInitialSuggestions(
        mapped,
        { "2": { x: 25, y: 30 } },
        { "1": [{ x: 99, y: 99 }] },
      ),
    );
    expect(completed[0]).toMatchObject({
      points,
      quantity: 8,
      note: "Check source",
    });
    expect(completed[1].points).toEqual([{ x: 25, y: 30 }]);
  });

  it("rejects out-of-range and excessive marker coordinates", () => {
    expect(() =>
      applyInitialSuggestions(
        "1\t0012\tBolt",
        {},
        {
          "1": [{ x: 101, y: 20 }],
        },
      ),
    ).toThrow();
    expect(() =>
      applyInitialSuggestions(
        "1\t0012\tBolt",
        {},
        {
          "1": Array.from({ length: 11 }, (_, x) => ({ x, y: 5 })),
        },
      ),
    ).toThrow();
  });
});
