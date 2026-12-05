import { pool } from "./db";
import { uuid } from "./catalogue";
import type { EpcItem } from "@/modules/epc/schema";

export type PublicComponent = Pick<
  EpcItem,
  "item" | "number" | "name" | "quantity" | "wear" | "points"
> & { part_id: string };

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
  return {
    id: a.id,
    title: a.title,
    manufacturer: a.manufacturer,
    source: a.source,
    image: "data:image/webp;base64," + a.image.toString("base64"),
    items: a.items,
  };
}
