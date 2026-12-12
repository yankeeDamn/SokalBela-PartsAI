import { pool } from "./db";
import { uuid } from "./catalogue";
import { epcRegion, type EpcItem } from "@/modules/epc/schema";

export type PublicComponent = Pick<
  EpcItem,
  "item" | "number" | "name" | "quantity" | "wear" | "points" | "region"
> & {
  part_id: string;
  media?: { id: string; illustrative: boolean; view_type: string };
  mediaOptions?: { id: string; illustrative: boolean; view_type: string }[];
};

async function ready() {
  const r = await pool().query(
    "SELECT to_regprocedure('public.epc_customer_assembly(uuid)') IS NOT NULL AS ready",
  );
  return Boolean(r.rows[0].ready);
}

type RelatedAssembly = { id: string; title: string; manufacturer: string };

export async function relatedAssembliesBatch(ids: string[]) {
  const unique = [...new Set(ids.map((id) => uuid.parse(id)))];
  const byPart = new Map<string, RelatedAssembly[]>(
    unique.map((id) => [id, []]),
  );
  if (!unique.length || !(await ready())) return byPart;
  const result = await pool().query<RelatedAssembly & { part_id: string }>(
    `SELECT requested.part_id, a.id, a.title, a.manufacturer
       FROM unnest($1::uuid[]) AS requested(part_id)
       CROSS JOIN LATERAL public.epc_related_assemblies(requested.part_id) a
       ORDER BY requested.part_id, a.title, a.id`,
    [unique],
  );
  for (const { part_id, ...assembly } of result.rows)
    byPart.get(part_id)?.push(assembly);
  return byPart;
}

export async function relatedAssemblies(id: string) {
  return (await relatedAssembliesBatch([id])).get(id) ?? [];
}

export async function customerAssembly(id: string) {
  if (!(await ready())) return null;
  const r = await pool().query<{
    id: string;
    title: string;
    manufacturer: string;
    source: string;
    image: Buffer;
    items: PublicComponent[];
  }>("SELECT * FROM public.epc_customer_assembly($1)", [uuid.parse(id)]);
  const a = r.rows[0];
  if (!a || !a.items.length) return null;
  const media = await pool().query<{
    part_id: string;
    id: string;
    illustrative: boolean;
    view_type: string;
  }>(
    `SELECT m.part_id,m.id,m.illustrative,m.view_type
      FROM part_media m JOIN parts p ON p.id=m.part_id
      WHERE m.part_id=ANY($1::uuid[]) AND m.approved_at IS NOT NULL AND m.removed_at IS NULL
      AND p.state='published'
      ORDER BY m.part_id,m.is_primary DESC,m.illustrative,m.approved_at DESC,m.created_at DESC,m.id`,
    [a.items.map((i) => i.part_id)],
  );
  const byPart = new Map<string, typeof media.rows>();
  for (const photo of media.rows) {
    const photos = byPart.get(photo.part_id) ?? [];
    photos.push(photo);
    byPart.set(photo.part_id, photos);
  }
  return {
    id: a.id,
    title: a.title,
    manufacturer: a.manufacturer,
    source: a.source,
    image: "data:image/webp;base64," + a.image.toString("base64"),
    items: a.items.map((i) => ({
      ...i,
      region: epcRegion.safeParse(i.region).data,
      media: byPart.get(i.part_id)?.[0],
      mediaOptions: byPart.get(i.part_id) ?? [],
    })),
  };
}
