import { expect, it } from "vitest";
import { z } from "zod";
import { bounds } from "./geometry";
it("accepts normalized bounding boxes and rejects boxes outside the image", () => {
  expect(bounds.parse({ x: 0, y: 0, width: 1, height: 1 }).width).toBe(1);
  expect(() => bounds.parse({ x: 0.9, y: 0, width: 0.2, height: 1 })).toThrow(
    z.ZodError,
  );
});
