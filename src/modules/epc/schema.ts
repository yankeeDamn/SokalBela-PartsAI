import { z } from "zod";

export const epcPoint = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});
export const epcRegion = z
  .object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    width: z.number().min(0.5).max(100),
    height: z.number().min(0.5).max(100),
  })
  .refine((r) => r.x + r.width <= 100 && r.y + r.height <= 100, {
    message: "Region must fit inside the diagram",
  });

export const epcItem = z.object({
  item: z.string().trim().min(1).max(30),
  number: z.string().trim().max(160),
  name: z.string().trim().min(1).max(160),
  quantity: z.number().int().min(1).max(100000).nullable(),
  wear: z.boolean(),
  points: z.array(epcPoint).min(1).max(10),
  region: epcRegion.optional(),
  note: z.string().trim().max(1200).default(""),
});
export const epcItems = z
  .array(epcItem)
  .min(1)
  .max(250)
  .refine((items) => new Set(items.map((i) => i.item)).size === items.length, {
    message: "Item references must be unique",
  });
export const epcDraftMappings = z
  .array(
    z.object({
      item: z.string().min(1).max(30),
      points: z.array(epcPoint.nullable()).min(1).max(10),
      region: epcRegion.optional(),
    }),
  )
  .min(1)
  .max(250);
export const epcDraftData = z.object({
  source: z.string().trim().min(1).max(1200),
  rights: z.string().trim().min(1).max(1200),
  mappings: epcDraftMappings,
});
export type EpcDraftData = z.infer<typeof epcDraftData>;

export const epcImport = z.object({
  title: z.string().trim().min(1).max(160),
  source: z.string().trim().min(1).max(1200),
  rights: z.string().trim().min(1).max(1200),
  image: z
    .string()
    .min(1)
    .max(480000)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  items: epcItems,
});
export type EpcItem = z.infer<typeof epcItem>;
export type EpcLink = {
  id: string;
  name: string;
  original_number: string;
  category: string;
  state: string;
  specifications: Record<string, string>;
  source: string;
};

export type EpcMedia = {
  editable_draft?: boolean;
  removed: boolean;
  is_primary: boolean;
  quality_warning: string | null;
  pending_change: string | null;
  id: string;
  view_type: string;
  attribution: string;
  licence: string;
  illustrative: boolean;
  approved: boolean;
};
