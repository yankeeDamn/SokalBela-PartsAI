import { publishedClaim } from "./published-claims";
import { z } from "zod";
import { normalizePartNumber } from "@/modules/search/normalize";
import { audit, platform, memberRole, Problem, pool, type Context } from "./db";
export const short = z.string().trim().min(1).max(160);
export const note = z.string().trim().min(1).max(1200);
export const uuid = z.uuid();
// Status notes do not establish public display rights.
export function requirePublicPermission(value: unknown) {
  const permission = note.parse(value);
  if (
    /^(publish|yes|ok|approved|authorized|permission|n\/a|none)$/i.test(
      permission,
    ) ||
    /\b(internal|testing|test only|private|pending|unknown|unconfirmed|not authorized|no permission)\b/i.test(
      permission,
    )
  )
    throw new Problem(409, "Confirmed public display permission required");
  return permission;
}
export const draftSchema = z.object({
  manufacturer: uuid,
  category: uuid,
  number: short,
  name: short,
  aliases: z.string().trim().max(500).default(""),
  source: note,
  permission: note,
  specifications: z.record(short, short).default({}),
});
export async function draft(ctx: Context, input: z.input<typeof draftSchema>) {
  if (!ctx.grants.some((g) => ["admin", "catalogue"].includes(g))) {
    memberRole(ctx, ["owner", "inventory"]);
    if (ctx.kind !== "supplier")
      throw new Problem(403, "Supplier or catalogue access required");
  }
  const p = draftSchema.parse(input),
    norm = normalizePartNumber(p.number);
  if (!norm) throw new Problem(400, "Part markings are required");
  const result = await ctx.db.query(
    "INSERT INTO parts(manufacturer_id,category_id,original_number,normalized_number,name,aliases,source,permission,specifications,contributor,owner_org) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id",
    [
      p.manufacturer,
      p.category,
      p.number,
      norm,
      p.name,
      p.aliases,
      p.source,
      p.permission,
      p.specifications,
      ctx.user,
      ctx.org,
    ],
  );
  await audit(ctx, "draft", result.rows[0].id);
  return result.rows[0];
}
export async function review(
  ctx: Context,
  id: string,
  step: string,
  evidence: string,
  reviewer?: string,
) {
  const result = await ctx.db.query(
    "SELECT * FROM parts WHERE id=$1 FOR UPDATE",
    [uuid.parse(id)],
  );
  const p = result.rows[0];
  if (!p) throw new Problem(404, "Part unavailable");
  let assigned = p.reviewer;
  if (step === "submitted") {
    if (
      p.contributor !== ctx.user ||
      !["draft", "needs_correction"].includes(p.state)
    )
      throw new Problem(409, "Only the contributor can submit a draft");
  } else if (step === "under_review") {
    platform(ctx, "catalogue");
    if (p.state !== "submitted" || !reviewer || reviewer === p.contributor)
      throw new Problem(
        409,
        "Choose an independent reviewer for a submitted part",
      );
    const r = await ctx.db.query(
      "SELECT 1 FROM platform_roles r JOIN users u ON u.id=r.user_id WHERE r.user_id=$1 AND r.role IN ('verifier','admin') AND NOT u.suspended",
      [reviewer],
    );
    if (!r.rowCount) throw new Problem(400, "Reviewer unavailable");
    assigned = reviewer;
  } else if (["verified", "rejected", "needs_correction"].includes(step)) {
    platform(ctx, "verifier");
    if (
      p.state !== "under_review" ||
      p.reviewer !== ctx.user ||
      p.contributor === ctx.user
    )
      throw new Problem(403, "Independent assigned reviewer required");
    await ctx.db.query(
      "INSERT INTO reviews(part_id,reviewer,decision,evidence) VALUES($1,$2,$3,$4)",
      [id, ctx.user, step, note.parse(evidence)],
    );
  } else if (step === "published") {
    platform(ctx, "catalogue");
    if (p.state !== "verified" || !p.permission.trim())
      throw new Problem(
        409,
        "Reviewed identity and display permission required",
      );
    requirePublicPermission(p.permission);
    if (
      (
        await ctx.db.query(
          "SELECT 1 FROM parts WHERE state='published' AND manufacturer_id=$1 AND normalized_number=$2",
          [p.manufacturer_id, p.normalized_number],
        )
      ).rowCount
    )
      throw new Problem(
        409,
        "Published reference collision requires resolution",
      );
  } else if (step === "suspended") {
    platform(ctx, "catalogue");
    if (p.state !== "published")
      throw new Problem(409, "Only published records can be suspended");
  } else throw new Problem(400, "Unknown review action");
  await ctx.db.query(
    "UPDATE parts SET state=$1,reviewer=$2,reviewed_at=CASE WHEN $1='verified' THEN now() ELSE reviewed_at END WHERE id=$3",
    [step, assigned, id],
  );
  await audit(ctx, step, id);
  return { id, state: step };
}
export async function search(
  q: string,
  category: string | null,
  offset = 0,
  brand = "",
) {
  const t = z.string().max(160).parse(q.trim()),
    c = category ? uuid.parse(category) : null;
  const result = await pool().query(
    `SELECT p.id,p.original_number,p.name,m.name AS manufacturer,c.name AS category,p.reviewed_at,(p.reviewer IS NOT NULL AND p.reviewer<>p.contributor) AS independently_reviewed,
 CASE WHEN p.original_number=$1 THEN 'Exact original marking' WHEN claim.kind IS NOT NULL THEN 'Reviewed '||claim.kind WHEN p.normalized_number=$2 THEN 'Normalized marking' WHEN lower(p.name)=lower($1) THEN 'Exact name' ELSE 'Catalogue match' END AS match
 FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id JOIN categories c ON c.id=p.category_id LEFT JOIN LATERAL (SELECT k.kind FROM part_claims k WHERE k.part_id=p.id AND ${publishedClaim} AND lower(k.value)=lower($1) ORDER BY CASE k.kind WHEN 'oem' THEN 1 WHEN 'alternative' THEN 2 WHEN 'compatibility' THEN 3 ELSE 4 END LIMIT 1) claim ON true
 WHERE p.state='published' AND ($3::uuid IS NULL OR p.category_id=$3) AND ($5='' OR lower(m.name)=lower($5))
 AND ($1='' OR claim.kind IS NOT NULL OR strpos(lower(p.original_number),lower($1))>0 OR lower(m.name)=lower($1) OR lower(c.name)=lower($1) OR p.normalized_number=$2 OR to_tsvector('simple',p.name||' '||p.aliases) @@ plainto_tsquery('simple',$1) OR p.name % $1)
 ORDER BY (p.original_number=$1) DESC, CASE claim.kind WHEN 'oem' THEN 1 WHEN 'alternative' THEN 2 WHEN 'compatibility' THEN 3 ELSE 4 END,(p.normalized_number=$2) DESC,(lower(p.name)=lower($1)) DESC,similarity(p.name,$1) DESC,p.id LIMIT 25 OFFSET $4`,
    [t, normalizePartNumber(t), c, offset, brand],
  );
  return result.rows;
}
