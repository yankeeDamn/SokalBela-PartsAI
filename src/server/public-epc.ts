import { pool } from "./db";
import { uuid } from "./catalogue";
import { epcRegion, type EpcItem } from "@/modules/epc/schema";

export type PublicComponent = Pick<
  EpcItem,
  "item" | "number" | "name" | "quantity" | "wear" | "points" | "region"
> & {
  part_id: string;
  media?: { id: string; illustrative: boolean; view_type: string };
};

async function ready() {
  const r = await pool().query(
    "SELECT to_regprocedure('public.epc_customer_assembly(uuid)') IS NOT NULL AS ready",
  );
  return Boolean(r.rows[0].ready);
}

export async function relatedAssemblies(id: string) {
  if (!(await ready())) return [];
  return (
    await pool().query<{ id: string; title: string; manufacturer: string }>(
      "SELECT * FROM public.epc_related_assemblies($1)",
      [uuid.parse(id)],
    )
  ).rows;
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
    `SELECT DISTINCT ON (m.part_id) m.part_id,m.id,m.illustrative,m.view_type
      FROM part_media m JOIN parts p ON p.id=m.part_id
      WHERE m.part_id=ANY($1::uuid[]) AND m.approved_at IS NOT NULL
      AND p.state='published'
      ORDER BY m.part_id,m.illustrative,m.created_at,m.id`,
    [a.items.map((i) => i.part_id)],
  );
  const byPart = new Map(media.rows.map((m) => [m.part_id, m]));
  return {
    id: a.id,
    title: a.title,
    manufacturer: a.manufacturer,
    source: a.source,
    image: "data:image/webp;base64," + a.image.toString("base64"),
    items: a.items.map((i) => ({
      ...i,
      region: epcRegion.safeParse(i.region).data,
      media: byPart.get(i.part_id),
    })),
  };
}
