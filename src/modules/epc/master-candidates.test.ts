import { describe, expect, it } from "vitest";
import {
  masterCandidates,
  sourceChecks,
  suggestedCategory,
} from "./master-candidates";
import type { EpcItem } from "./schema";

function item(item: string, number: string, name: string): EpcItem {
  return {
    item,
    number,
    name,
    quantity: 2,
    wear: false,
    points: [{ x: 10, y: 20 }],
    note: "",
  };
}

describe("EPC master candidates", () => {
  it("keeps original markings and groups repeated identical references", () => {
    const rows = [item("1", "0012", "Nut"), item("2", "0012", "Nut")];
    const result = masterCandidates(rows, [], "org");
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      number: "0012",
      normalized: "0012",
      references: ["1", "2"],
      status: "ready",
    });
    expect(rows[0].points).toEqual([{ x: 10, y: 20 }]);
  });

  it("blocks conflicting numbers, descriptions and missing markings", () => {
    const result = masterCandidates(
      [
        item("1", "0012", "Nut"),
        item("2", "0012", "Washer"),
        item("3", "A-12", "Bolt"),
        item("4", "A12", "Bolt"),
        item("5", "", "Unknown"),
      ],
      [],
      "org",
    );
    expect(result.map((c) => c.status)).toEqual([
      "conflict",
      "conflict",
      "missing",
    ]);
  });

  it("skips exact own matches and blocks normalized or foreign collisions", () => {
    const existing = {
      original_number: "0012",
      normalized_number: "0012",
      name: "Nut",
      owner_org: "org",
    };
    const rows = [item("1", "0012", "Nut")];
    expect(masterCandidates(rows, [existing], "org")[0].status).toBe(
      "existing",
    );
    expect(
      masterCandidates(rows, [{ ...existing, owner_org: "other" }], "org")[0]
        .status,
    ).toBe("conflict");
    expect(
      masterCandidates(rows, [{ ...existing, name: "Bolt" }], "org")[0].status,
    ).toBe("conflict");
  });

  it("only suggests categories already present in the active list", () => {
    expect(
      suggestedCategory("Torque arm", [{ id: "a", name: "Torque rods" }]),
    ).toBe("a");
    expect(suggestedCategory("Washer", [])).toBe("");
  });
});

it("keeps every conflicting reference together and separates unnumbered items from draft candidates", () => {
  const checks = sourceChecks(
    masterCandidates(
      [
        item("1", "0012", "Nut"),
        item("2", "0012", "Washer"),
        item("3", "", "Unknown"),
        item("4", "A12", "Bolt"),
      ],
      [],
      "org",
    ),
  );
  expect(checks.map((x) => x.references)).toEqual([["1", "2"], ["3"]]);
  expect(checks[1].guidance).toContain("unlinked");
});
