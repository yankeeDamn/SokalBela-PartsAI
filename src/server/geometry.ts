import { z } from "zod";
export const bounds = z
  .object({
    x: z.coerce.number().min(0).max(1),
    y: z.coerce.number().min(0).max(1),
    width: z.coerce.number().positive().max(1),
    height: z.coerce.number().positive().max(1),
  })
  .refine(
    (b) => b.x + b.width <= 1 && b.y + b.height <= 1,
    "Rectangle must be inside the image",
  );
