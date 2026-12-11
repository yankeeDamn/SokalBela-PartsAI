import { describe, expect, it } from "vitest";
import {
  applyMarkerSuggestions,
  applyRepeatedMarkers,
  pendingRepeatedMarkers,
  repeatedMarkerCandidates,
  excludeTableReferences,
  tableReferenceCells,
  markerSuggestions,
  markerSuggestionsAcrossReads,
  markerScanBounds,
  mergeMarkerReads,
  normalizeMarkerLabel,
  nextPendingMarker,
  pendingMarkerSuggestions,
} from "./read-markers";

describe("markerSuggestions", () => {
  it("accepts exact unique labels without guessing repeated or weak labels", () => {
    const word = (text: string, confidence: number) => ({
      text,
      confidence,
      bbox: { x0: 20, y0: 30, x1: 40, y1: 50 },
    });
    expect(
      markerSuggestions(
        [
          word("1", 95),
          word("2", 99),
          word("2", 90),
          word("3", 40),
          word("4.1", 98),
          word("05", 99),
        ],
        ["1", "2", "3", "4.1", "5"],
        100,
        100,
      ),
    ).toEqual({ "1": { x: 30, y: 40 }, "4.1": { x: 30, y: 40 } });
  });
});

describe("bulk marker mapping", () => {
  it("only fills explicitly accepted unique pending single markers", () => {
    const old = { x: 1, y: 2 };
    const suggested = { x: 25, y: 40 };
    const mappings = [
      { item: "1", points: [old], region: "keep" },
      { item: "2", points: [null], region: "keep" },
      { item: "3", points: [null, null], region: "keep" },
      { item: "4", points: [null], region: "keep" },
      { item: "5", points: [null], region: "keep" },
    ];
    const suggestions = {
      "1": suggested,
      "2": suggested,
      "3": suggested,
      "4": suggested,
      "5": { x: 101, y: 30 },
    };
    expect(pendingMarkerSuggestions(mappings, suggestions)).toEqual(["2", "4"]);
    const next = applyMarkerSuggestions(mappings, suggestions, [
      "1",
      "2",
      "3",
      "5",
    ]);
    expect(next[0]).toBe(mappings[0]);
    expect(next[1]).toEqual({
      item: "2",
      points: [suggested],
      region: "keep",
    });
    expect(next.slice(2)).toEqual(mappings.slice(2));
    expect(mappings[1].points).toEqual([null]);
    expect(nextPendingMarker(next, 1)).toEqual({ index: 2, marker: 0 });
    expect(nextPendingMarker(next, 5)).toEqual({ index: 2, marker: 0 });
  });

  it("finds the next missing point and stops when all are mapped", () => {
    const p = { x: 2, y: 3 };
    expect(nextPendingMarker([{ item: "1", points: [p, null] }], 0)).toEqual({
      index: 0,
      marker: 1,
    });
    expect(nextPendingMarker([{ item: "1", points: [p] }], 0)).toBeNull();
    expect(nextPendingMarker([], 0)).toBeNull();
  });
});

describe("circled label fallback", () => {
  it("normalizes surrounding brackets without guessing digits", () => {
    expect(normalizeMarkerLabel("(13)")).toBe("13");
    expect(normalizeMarkerLabel("[38]")).toBe("38");
    expect(normalizeMarkerLabel("1B")).toBe("1B");
  });

  it("merges nearby repeated reads and rejects conflicting positions", () => {
    expect(
      mergeMarkerReads([
        { "13": { x: 10, y: 20 }, "38": { x: 5, y: 10 } },
        { "13": { x: 10.5, y: 20 }, "38": { x: 50, y: 60 } },
      ]),
    ).toEqual({ "13": { x: 10, y: 20 } });
  });
});

describe("OCR scan area and cross-pass ambiguity", () => {
  it("excludes table margins while preserving full-image coordinates", () => {
    expect(
      markerScanBounds(1000, 800, {
        left: 10,
        top: 5,
        right: 30,
        bottom: 15,
      }),
    ).toEqual({ x: 100, y: 40, w: 600, h: 640 });
    expect(() =>
      markerScanBounds(1000, 800, {
        left: 50,
        right: 50,
        top: 0,
        bottom: 0,
      }),
    ).toThrow();
  });

  it("does not resurrect a duplicate label from a later tile", () => {
    const word = (text: string, x: number, confidence = 95) => ({
      text,
      confidence,
      bbox: { x0: x, y0: 30, x1: x + 2, y1: 32 },
    });
    expect(
      markerSuggestionsAcrossReads(
        [
          [word("1", 10), word("1", 80), word("2", 25)],
          [word("1", 10), word("2", 25.2, 90)],
        ],
        ["1", "2"],
        100,
        100,
      ),
    ).toEqual({ "2": { x: 26, y: 31 } });
  });
});

describe("parts-table reference filtering", () => {
  const word = (text: string, x: number, y: number, w = 12) => ({
    text,
    confidence: 95,
    bbox: { x0: x, y0: y, x1: x + w, y1: y + 10 },
  });
  const table = [1, 2, 3, 4, 5].flatMap((n) => [
    word(String(n), 40, 550 + n * 25),
    word("AX-00" + n, 80, 550 + n * 25, 45),
    word("Bearing", 160, 550 + n * 25, 55),
  ]);

  it("ignores repeated table cells while keeping diagram labels", () => {
    const diagram = [word("1", 400, 120), word("2", 300, 250)];
    const filtered = excludeTableReferences(
      [[...diagram, ...table], [word("1", 42, 576)]],
      800,
      800,
    );
    expect(filtered.cells).toBe(5);
    const result = markerSuggestionsAcrossReads(
      filtered.passes,
      ["1", "2", "3"],
      800,
      800,
    );
    expect(Object.keys(result)).toEqual(["1", "2"]);
    expect(result["1"].x).toBeCloseTo(50.75);
    expect(result["1"].y).toBeCloseTo(15.625);
    expect(result["2"].x).toBeCloseTo(38.25);
    expect(result["2"].y).toBeCloseTo(31.875);
  });

  it("does not remove isolated label clusters without aligned table evidence", () => {
    const isolated = table.slice(0, 9);
    expect(tableReferenceCells(isolated, 800, 800)).toEqual([]);
    const filtered = excludeTableReferences([isolated], 800, 800);
    expect(filtered.passes).toEqual([isolated]);
  });

  it("does not resolve two genuine conflicting diagram positions", () => {
    const filtered = excludeTableReferences(
      [[...table, word("1", 300, 100), word("1", 450, 200)]],
      800,
      800,
    );
    expect(
      markerSuggestionsAcrossReads(filtered.passes, ["1"], 800, 800),
    ).toEqual({});
  });
});

describe("repeated marker candidates", () => {
  const word = (x: number, confidence = 95) => ({
    text: "4",
    confidence,
    bbox: { x0: x, y0: 20, x1: x + 2, y1: 22 },
  });

  it("retains separately corroborated occurrences without changing unique suggestions", () => {
    const passes = [
      [word(10), word(70)],
      [word(10.2), word(70.3)],
    ];
    expect(markerSuggestionsAcrossReads(passes, ["4"], 100, 100)).toEqual({});
    expect(repeatedMarkerCandidates(passes, ["4"], 100, 100)).toEqual({
      "4": [
        { x: 11, y: 21 },
        { x: 71, y: 21 },
      ],
    });
  });

  it("rejects uncorroborated or weak additional locations", () => {
    expect(
      repeatedMarkerCandidates(
        [
          [word(10), word(70)],
          [word(10), word(70, 40)],
        ],
        ["4"],
        100,
        100,
      ),
    ).toEqual({});
    expect(
      repeatedMarkerCandidates(
        [
          [word(10), word(70)],
          [word(10), word(70), word(40)],
        ],
        ["4"],
        100,
        100,
      ),
    ).toEqual({});
  });

  it("fills only explicitly accepted wholly empty matching groups", () => {
    const points = [
      { x: 11, y: 21 },
      { x: 71, y: 21 },
    ];
    const mappings = [
      { item: "1", points: [null, null] },
      { item: "2", points: [points[0], null] },
      { item: "3", points: [null] },
      { item: "4", points: [null, null] },
      { item: "5", points: [null, null] },
    ];
    const candidates = {
      "1": points,
      "2": points,
      "3": points,
      "4": points,
      "5": [points[0], points[0]],
    };
    expect(pendingRepeatedMarkers(mappings, candidates)).toEqual(["1", "4"]);
    const next = applyRepeatedMarkers(mappings, candidates, ["1", "2", "5"]);
    expect(next[0].points).toEqual(points);
    expect(next.slice(1)).toEqual(mappings.slice(1));
    expect(mappings[0].points).toEqual([null, null]);
  });
});
