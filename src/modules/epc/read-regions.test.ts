import { describe, expect, it } from "vitest";
import {
  applyRegionSuggestions,
  markersFromRegions,
  suggestRegions,
} from "./read-regions";

function diagram() {
  const pixels = new Uint8ClampedArray(100 * 100 * 4).fill(255);
  for (const left of [10, 60]) {
    for (let y = 30; y < 50; y++) {
      for (let x = left; x < left + 20; x++) {
        const i = (y * 100 + x) * 4;
        pixels[i] = pixels[i + 1] = pixels[i + 2] = 0;
      }
    }
  }
  return pixels;
}

describe("region suggestions", () => {
  it("detects separate artwork bounds near unique anchors", () => {
    expect(
      suggestRegions(diagram(), 100, 100, [
        { item: "1", point: { x: 20, y: 40 } },
        { item: "2", point: { x: 70, y: 40 } },
        { item: "3", point: { x: 95, y: 95 } },
      ]),
    ).toEqual({
      "1": { x: 10, y: 30, width: 20, height: 20 },
      "2": { x: 60, y: 30, width: 20, height: 20 },
    });
  });

  it("isolates colored artwork from neutral leader lines", () => {
    const pixels = diagram();
    for (let y = 30; y < 50; y++) {
      for (let x = 10; x < 30; x++) {
        const i = (y * 100 + x) * 4;
        pixels[i] = 220;
        pixels[i + 1] = 150;
        pixels[i + 2] = 40;
      }
    }
    for (let x = 30; x < 60; x++) {
      const i = (40 * 100 + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 50;
    }
    expect(
      suggestRegions(
        pixels,
        100,
        100,
        [{ item: "1", point: { x: 20, y: 40 } }],
        "color",
      ),
    ).toEqual({ "1": { x: 10, y: 30, width: 20, height: 20 } });
  });

  it("excludes outside artwork and rejects crops clipped by scan margins", () => {
    const anchors = [
      { item: "1", point: { x: 20, y: 40 } },
      { item: "2", point: { x: 70, y: 40 } },
    ];
    expect(
      suggestRegions(diagram(), 100, 100, anchors, "dark", {
        left: 0,
        top: 0,
        right: 45,
        bottom: 0,
      }),
    ).toEqual({ "1": { x: 10, y: 30, width: 20, height: 20 } });
    expect(
      suggestRegions(diagram(), 100, 100, anchors, "dark", {
        left: 15,
        top: 0,
        right: 0,
        bottom: 0,
      }),
    ).toEqual({ "2": { x: 60, y: 30, width: 20, height: 20 } });
  });

  it("does not assign the same artwork to multiple references", () => {
    expect(
      suggestRegions(diagram(), 100, 100, [
        { item: "1", point: { x: 20, y: 40 } },
        { item: "2", point: { x: 22, y: 40 } },
      ]),
    ).toEqual({});
  });


  it("proposes smaller isolated shapes only in detail mode", () => {
    const size = 200;
    const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 80; y < 84; y++) {
      for (let x = 80; x < 90; x++) {
        const i = (y * size + x) * 4;
        pixels[i] = pixels[i + 1] = pixels[i + 2] = 0;
      }
    }
    const anchors = [{ item: "1", point: { x: 42, y: 41 } }];
    expect(suggestRegions(pixels, size, size, anchors)).toEqual({});
    expect(suggestRegions(pixels, size, size, anchors, "detail")).toEqual({
      "1": { x: 40, y: 40, width: 5, height: 2 },
    });
    expect(
      suggestRegions(
        pixels,
        size,
        size,
        [...anchors, { item: "2", point: { x: 43, y: 41 } }],
        "detail",
      ),
    ).toEqual({});
  });

  it("keeps existing crops and points and only accepts selected crops", () => {
    const region = { x: 10, y: 30, width: 20, height: 20 };
    const point = { x: 1, y: 2 };
    const mappings = [
      { item: "1", points: [point], region },
      { item: "2", points: [null] },
      { item: "3", points: [null] },
      { item: "4", points: [null, null], region },
    ];
    const next = applyRegionSuggestions(
      mappings,
      { "1": { ...region, x: 50 }, "2": region, "3": region },
      ["1", "2"],
    );
    expect(next[0]).toBe(mappings[0]);
    expect(next[1]).toEqual({ ...mappings[1], region });
    expect(next[2]).toBe(mappings[2]);
    expect(markersFromRegions(next)).toEqual({ "2": { x: 20, y: 40 } });
  });
});
