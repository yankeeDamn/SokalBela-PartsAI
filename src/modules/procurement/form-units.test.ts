import { describe, expect, it } from "vitest";
import { hundredths } from "./form-units";

describe("procurement display units", () => {
  it("converts rupees to integer paise without rounding errors", () => {
    expect(hundredths("1250.50", "Price")).toBe("125050");
    expect(hundredths("0.29", "Price")).toBe("29");
    expect(hundredths("10.5", "Price")).toBe("1050");
    expect(hundredths("0", "Shipping")).toBe("0");
  });

  it("converts percentages to integer basis points", () => {
    expect(hundredths("18", "GST")).toBe("1800");
    expect(hundredths("7.25", "Discount")).toBe("725");
    expect(hundredths("100", "GST")).toBe("10000");
  });

  it("rejects ambiguous, negative and unsafe inputs", () => {
    for (const value of ["", "-1", "0.001", "1e3", "1,000", "Infinity"])
      expect(() => hundredths(value, "Price")).toThrow();
    expect(() => hundredths("999999999999999999", "Price")).toThrow();
  });
});
