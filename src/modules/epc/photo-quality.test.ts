import { it, expect } from "vitest";
import { photoWarning } from "./photo-quality";
it("distinguishes low resolution from low detail", () => {
  const flat = new Uint8Array(64);
  const edges = flat.map((_, i) => (i % 2 ? 255 : 0));
  expect(photoWarning(900, 900, flat, 8)).toContain("Possible blur");
  expect(photoWarning(1200, 200, edges, 8)).toContain("Low resolution");
  expect(photoWarning(900, 900, edges, 8)).toBe("");
});
