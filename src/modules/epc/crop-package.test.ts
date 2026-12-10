import { describe, expect, it } from "vitest";
import { readCropPackage } from "./crop-package";
import type { EpcItem } from "./schema";

const id = "11111111-1111-4111-8111-111111111111";
const hash = "a".repeat(64);
const region = { x: 10, y: 10, width: 5, height: 5 };
const item: EpcItem = {
  item: "1",
  number: "0012",
  name: "Fixture part",
  points: [{ x: 20, y: 30 }],
  quantity: 2,
  wear: false,
  note: "",
};
const items = [item, { ...item, item: "2", region }];
const entry = { item: "1", number: "0012", region, note: "Review" };

function read(regions: unknown[], assemblyId = id, imageSha256 = hash) {
  return readCropPackage(
    JSON.stringify({ assemblyId, imageSha256, regions }),
    id,
    hash,
    items,
  );
}

describe("bulk crop packages", () => {
  it("previews only missing regions and preserves existing mappings", () => {
    const result = read([entry, { ...entry, item: "2" }]);
    expect(result.suggestions).toEqual({ "1": region });
    expect(result.notes).toEqual({ "1": "Review" });
    expect(result.skipped).toBe(1);
    expect(items[0].region).toBeUndefined();
    expect(items[0].points).toEqual([{ x: 20, y: 30 }]);
  });

  it("rejects a different assembly or image", () => {
    expect(() =>
      read([entry], "22222222-2222-4222-8222-222222222222"),
    ).toThrow();
    expect(() => read([entry], id, "b".repeat(64))).toThrow();
  });

  it("rejects conflicting references, invalid bounds and unexpected fields", () => {
    expect(() => read([entry, entry])).toThrow();
    expect(() => read([{ ...entry, item: "missing" }])).toThrow();
    expect(() => read([{ ...entry, number: "12" }])).toThrow();
    expect(() =>
      read([{ ...entry, region: { ...region, x: 99 } }]),
    ).toThrow();
    expect(() => read([{ ...entry, points: [] }])).toThrow();
  });
});
