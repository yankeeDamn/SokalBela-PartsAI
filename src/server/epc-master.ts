import { z } from "zod";
import { epcItems, type EpcItem } from "@/modules/epc/schema";
import {
  masterCandidates,
  type ExistingMaster,
} from "@/modules/epc/master-candidates";
import { normalizePartNumber } from "@/modules/search/normalize";
import { note, uuid } from "./catalogue";
import { audit, platform, Problem, type Context } from "./db";
import { managePart } from "./parts-management";

export async function epcMasterCandidates(
  ctx: Context,
  manufacturer: string,
  items: EpcItem[],
) {
  const numbers = [...new Set(items.map((i) => normalizePartNumber(i.number)))];
  const existing = await ctx.db.query<ExistingMaster>(
    "SELECT original_number,normalized_number,name,owner_org FROM parts WHERE manufacturer_id=$1 AND normalized_number=ANY($2::text[]) AND (owner_org=$3 OR state='published')",
    [manufacturer, numbers, ctx.org],
  );
  return masterCandidates(items, existing.rows, ctx.org);
}

export async function createEpcMasters(
  ctx: Context,
  fields: Record<string, unknown>,
) {
  platform(ctx, "admin");
  const id = uuid.parse(fields.id);
  const revision = z.string().min(1).max(100).parse(fields.revision);
  const permission = note.parse(fields.permission);
  const entries = z
    .array(
      z.object({ item: z.string().min(1).max(30), category: uuid }).strict(),
    )
    .min(1)
    .max(50)
    .parse(fields.entries);
  if (fields.reviewed !== true)
    throw new Problem(
      400,
      "Confirm source identity, categories and usage rights",
    );
  if (new Set(entries.map((e) => e.item)).size !== entries.length)
    throw new Problem(400, "Select unique component references");
  const row = (
    await ctx.db.query(
      "SELECT manufacturer_id,source,items,updated_at::text AS revision,published_at,replacement_data IS NOT NULL AS pending FROM epc_assemblies WHERE id=$1 AND org_id=$2 AND archived_at IS NULL FOR UPDATE",
      [id, ctx.org],
    )
  ).rows[0];
  if (!row) throw new Problem(404, "Assembly unavailable");
  if (row.revision !== revision || row.published_at || row.pending)
    throw new Problem(
      409,
      "Refresh the private assembly and finish pending mappings",
    );
  const active = await ctx.db.query(
    "SELECT id FROM manufacturers WHERE id=$1 AND archived_at IS NULL",
    [row.manufacturer_id],
  );
  if (!active.rowCount) throw new Problem(409, "Manufacturer is archived");
  const categories = [...new Set(entries.map((e) => e.category))];
  const valid = await ctx.db.query(
    "SELECT id FROM categories WHERE id=ANY($1::uuid[]) AND archived_at IS NULL",
    [categories],
  );
  if (valid.rowCount !== categories.length)
    throw new Problem(400, "Choose active categories");
  const items = epcItems.parse(row.items);
  const initial = await epcMasterCandidates(ctx, row.manufacturer_id, items);
  const byItem = new Map(initial.map((c) => [c.item, c]));
  const selected = entries.map((e) => {
    const c = byItem.get(e.item);
    if (!c || !["ready", "existing"].includes(c.status))
      throw new Problem(
        409,
        "Resolve conflicting or unknown component references first",
      );
    return { ...c, category: e.category };
  });
  // Match the existing master-edit lock order, then recheck all duplicates.
  selected.sort((a, b) => a.normalized.localeCompare(b.normalized));
  for (const c of selected)
    await ctx.db.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1,12))",
      [row.manufacturer_id + ":" + c.normalized],
    );
  const fresh = new Map(
    (await epcMasterCandidates(ctx, row.manufacturer_id, items)).map((c) => [
      c.item,
      c,
    ]),
  );
  const created: { item: string; id: string }[] = [];
  let skipped = 0;
  for (const c of selected) {
    const current = fresh.get(c.item);
    if (current?.status === "existing") {
      skipped++;
      continue;
    }
    if (current?.status !== "ready")
      throw new Problem(
        409,
        "Master records changed; refresh the candidate list",
      );
    const result = await managePart(ctx, {
      operation: "create",
      manufacturer: row.manufacturer_id,
      category: c.category,
      number: c.number,
      name: c.name,
      source: (
        String(row.source) +
        " · Assembly " +
        id +
        " · Item " +
        c.references.join(", ")
      ).slice(0, 1200),
      permission,
      specifications: {},
    });
    created.push({ item: c.item, id: result.id });
  }
  await audit(ctx, "epc-create-master-drafts", id);
  return { created, skipped };
}
