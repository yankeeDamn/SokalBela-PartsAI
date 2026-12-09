import { z } from "zod";
import { normalizePartNumber } from "@/modules/search/normalize";
import { draft, draftSchema, uuid } from "./catalogue";
import { audit, platform, Problem, type Context } from "./db";

export const partStates = [
  "draft",
  "submitted",
  "under_review",
  "verified",
  "published",
  "needs_correction",
  "rejected",
  "suspended",
  "archived",
] as const;

const filters = z.object({
  q: z.string().trim().max(160).catch("").default(""),
  manufacturer: z
    .union([uuid, z.literal("")])
    .catch("")
    .default(""),
  category: z
    .union([uuid, z.literal("")])
    .catch("")
    .default(""),
  state: z
    .union([z.enum(partStates), z.literal("")])
    .catch("")
    .default(""),
  review: z
    .enum(["", "independent", "not_recorded"])
    .catch("")
    .default(""),
  page: z.coerce.number().int().min(0).max(10000).catch(0).default(0),
  part: z
    .union([uuid, z.literal("")])
    .catch("")
    .default(""),
});

export async function managePart(
  ctx: Context,
  fields: Record<string, unknown>,
) {
  platform(ctx, "admin");
  const operation = z.enum(["create", "edit"]).parse(fields.operation);
  const p = draftSchema.parse(fields);
  if (Object.keys(p.specifications).length > 50)
    throw new Problem(400, "Use at most 50 technical specifications");
  const normalized = normalizePartNumber(p.number);
  if (!normalized) throw new Problem(400, "Part markings are required");
  const id = operation === "edit" ? uuid.parse(fields.id) : null;
  if (id) {
    const current = await ctx.db.query(
      "SELECT id FROM parts WHERE id=$1 AND owner_org=$2 AND contributor=$3 AND state='draft' FOR UPDATE",
      [id, ctx.org, ctx.user],
    );
    if (!current.rowCount)
      throw new Problem(409, "Only your own unsubmitted drafts can be edited");
    const evidence = await ctx.db.query(
      "SELECT EXISTS(SELECT 1 FROM part_media WHERE part_id=$1) OR EXISTS(SELECT 1 FROM part_claims WHERE part_id=$1) OR EXISTS(SELECT 1 FROM reviews WHERE part_id=$1) AS linked",
      [id],
    );
    if (evidence.rows[0].linked)
      throw new Problem(409, "Linked evidence prevents direct identity edits");
  }
  await ctx.db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,12))", [
    p.manufacturer + ":" + normalized,
  ]);
  const duplicate = await ctx.db.query(
    "SELECT 1 FROM parts WHERE manufacturer_id=$1 AND normalized_number=$2 AND (state='published' OR owner_org=$3) AND ($4::uuid IS NULL OR id<>$4) LIMIT 1",
    [p.manufacturer, normalized, ctx.org, id],
  );
  if (duplicate.rowCount)
    throw new Problem(409, "Possible duplicate. Review the existing part");
  if (!id) return draft(ctx, p);
  const result = await ctx.db.query(
    "UPDATE parts SET manufacturer_id=$2,category_id=$3,original_number=$4,normalized_number=$5,name=$6,aliases=$7,source=$8,permission=$9,specifications=$10 WHERE id=$1 RETURNING id",
    [
      id,
      p.manufacturer,
      p.category,
      p.number,
      normalized,
      p.name,
      p.aliases,
      p.source,
      p.permission,
      p.specifications,
    ],
  );
  await audit(ctx, "edit-draft-part", id);
  return result.rows[0];
}

export async function partsInventory(
  ctx: Context,
  input: Record<string, unknown>,
) {
  platform(ctx, "admin");
  const f = filters.parse(input);
  const args = [
    f.q,
    f.manufacturer || null,
    f.category || null,
    f.state,
    f.review,
  ];
  const where = `WHERE ($1='' OR strpos(lower(p.name),lower($1))>0
    OR strpos(lower(p.original_number),lower($1))>0
    OR strpos(lower(p.aliases),lower($1))>0)
    AND ($2::uuid IS NULL OR p.manufacturer_id=$2)
    AND ($3::uuid IS NULL OR p.category_id=$3)
    AND ($4='' OR p.state=$4)
    AND ($5='' OR (p.state='published' AND
      CASE WHEN $5='independent' THEN p.reviewer IS NOT NULL AND p.reviewer<>p.contributor
      ELSE p.reviewer IS NULL OR p.reviewer=p.contributor END))`;
  const total = await ctx.db.query(
    "SELECT count(*)::int AS n FROM parts p " + where,
    args,
  );
  const page = Math.min(
    f.page,
    Math.max(0, Math.ceil(total.rows[0].n / 30) - 1),
  );
  const records = await ctx.db.query<{
    id: string;
    name: string;
    original_number: string;
    manufacturer: string;
    category: string;
    state: string;
    owner_org: string;
    reviewer: string | null;
    independently_reviewed: boolean;
    source: string;
  }>(
    `SELECT p.id,p.name,p.original_number,p.state,p.owner_org,p.reviewer,p.source,(p.reviewer IS NOT NULL AND p.reviewer<>p.contributor) AS independently_reviewed,m.name AS manufacturer,c.name AS category
      FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id
      JOIN categories c ON c.id=p.category_id ${where}
      ORDER BY p.created_at DESC,p.id LIMIT 30 OFFSET $6`,
    [...args, page * 30],
  );
  const choices = async (sql: string) =>
    (await ctx.db.query<{ id: string; name: string }>(sql)).rows;
  const manufacturers = await choices(
    "SELECT id,name FROM manufacturers WHERE archived_at IS NULL ORDER BY name",
  );
  const categories = await choices(
    "SELECT id,name FROM categories WHERE archived_at IS NULL ORDER BY name",
  );
  const counts = await ctx.db.query<{ state: string; n: number }>(
    "SELECT state,count(*)::int AS n FROM parts GROUP BY state",
  );
  const reviewCounts = await ctx.db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM parts WHERE state='published' AND (reviewer IS NULL OR reviewer=contributor)",
  );
  const selected = f.part
    ? (
        await ctx.db.query<{
          id: string;
          name: string;
          original_number: string;
          manufacturer_id: string;
          category_id: string;
          manufacturer: string;
          category: string;
          aliases: string;
          source: string;
          permission: string;
          specifications: Record<string, string>;
          state: string;
          contributor: string;
          owner_org: string;
          reviewer: string | null;
          linked: boolean;
        }>(
          `SELECT p.id,p.name,p.original_number,p.manufacturer_id,p.category_id,
          m.name AS manufacturer,c.name AS category,p.aliases,p.source,p.permission,
          p.specifications,p.state,p.contributor,p.owner_org,p.reviewer,
          (EXISTS(SELECT 1 FROM part_media WHERE part_id=p.id)
          OR EXISTS(SELECT 1 FROM part_claims WHERE part_id=p.id)
          OR EXISTS(SELECT 1 FROM reviews WHERE part_id=p.id)) AS linked
          FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id
          JOIN categories c ON c.id=p.category_id WHERE p.id=$1`,
          [f.part],
        )
      ).rows[0]
    : undefined;
  const media = selected
    ? (
        await ctx.db.query<{
          id: string;
          view_type: string;
          attribution: string;
          approved: boolean;
        }>(
          "SELECT id,view_type,attribution,approved_at IS NOT NULL AS approved FROM part_media WHERE part_id=$1 ORDER BY created_at",
          [selected.id],
        )
      ).rows
    : [];
  const claims = selected
    ? (
        await ctx.db.query<{
          id: string;
          kind: string;
          label: string;
          value: string;
          approved: boolean;
        }>(
          "SELECT id,kind,label,value,approved_at IS NOT NULL AS approved FROM part_claims WHERE part_id=$1 ORDER BY kind,label LIMIT 100",
          [selected.id],
        )
      ).rows
    : [];
  return {
    filters: { ...f, page },
    total: total.rows[0].n as number,
    records: records.rows,
    manufacturers,
    categories,
    counts: counts.rows,
    unreviewedPublished: reviewCounts.rows[0].n,
    selected,
    media,
    claims,
  };
}
