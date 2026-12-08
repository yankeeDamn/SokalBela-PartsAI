import { describe, expect, it } from "vitest";
import { markerSuggestions } from "./read-markers";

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
