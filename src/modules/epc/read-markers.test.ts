import { describe, expect, it } from "vitest";
import {
  applyMarkerSuggestions,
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
