import { z } from "zod";
import { audit, memberRole, platform, Problem, type Context } from "./db";
import { requirePublicPermission, uuid } from "./catalogue";

export async function lockPhotos(ctx: Context, part: string) {
  await ctx.db.query(
    "SELECT pg_advisory_xact_lock(hashtextextended($1::text,17))",
    [part],
  );
}
export async function requestPhoto(
  ctx: Context,
  f: Record<string, unknown>,
  replacement?: { id: string; part: string },
) {
  memberRole(ctx, [
    "owner",
    "inventory",
    "annotator",
    "manufacturer_rep",
    "org_admin",
  ]);
  const id = uuid.parse(f.id);
  const action = replacement
    ? "replace"
    : z.enum(["primary", "remove", "restore"]).parse(f.operation);
  const reason = z.string().trim().min(1).max(300).parse(f.reason);
  const { db, user, org } = ctx;
  const target = await db.query(
    "SELECT part_id FROM part_media WHERE id=$1 AND owner_org=$2",
    [id, org],
  );
  const part = target.rows[0]?.part_id;
  if (!part || (replacement && replacement.part !== part))
    throw new Problem(404, "Photo unavailable");
  await lockPhotos(ctx, part);
  const result = await db.query(
    `INSERT INTO photo_changes(media_id,operation,requester,reason,replacement)
 SELECT m.id,$3,$4,$5,$6 FROM part_media m JOIN parts p ON p.id=m.part_id
 WHERE m.id=$1 AND m.owner_org=$2 AND p.owner_org=$2 AND p.state IN ('verified','published')
 AND photo_reviewer(p)<>p.contributor AND photo_reviewer(p)<>$4 AND m.approved_at IS NOT NULL
 AND ((m.removed_at IS NOT NULL)=($3='restore')) AND ($3<>'primary' OR NOT m.is_primary)
 ON CONFLICT DO NOTHING RETURNING id`,
    [id, org, action, user, reason, replacement?.id ?? null],
  );
  if (!result.rowCount)
    throw new Problem(
      409,
      "Check photo status, reviewer assignment and pending requests.",
    );
  await audit(ctx, "request-photo-" + action, id);
  return result.rows[0];
}

export async function decidePhoto(ctx: Context, f: Record<string, unknown>) {
  platform(ctx, "verifier");
  const { db, user } = ctx;
  const id = uuid.parse(f.id);
  const decision = z.enum(["approve", "reject"]).parse(f.decision);
  const part = (
    await db.query(
      "SELECT m.part_id FROM photo_changes c JOIN part_media m ON m.id=c.media_id WHERE c.id=$1",
      [id],
    )
  ).rows[0]?.part_id;
  if (!part) throw new Problem(404, "Change unavailable");
  await lockPhotos(ctx, part);
  const row = (
    await db.query(
      `SELECT c.*,m.licence,m.is_primary,m.removed_at,n.licence AS new_licence
 FROM photo_changes c JOIN part_media m ON m.id=c.media_id JOIN parts p ON p.id=m.part_id
 LEFT JOIN part_media n ON n.id=c.replacement
 WHERE c.id=$1 AND c.decision IS NULL AND c.requester<>$2 AND photo_reviewer(p)=$2
 AND p.contributor<>$2 AND m.contributor<>$2 AND m.approved_at IS NOT NULL
 AND p.state IN ('published','verified') AND p.owner_org=m.owner_org
 AND (n.id IS NULL OR (n.part_id=m.part_id AND n.owner_org=m.owner_org AND n.contributor=c.requester AND n.approved_at IS NULL AND n.removed_at IS NULL))
 FOR UPDATE OF c,m`,
      [id, user],
    )
  ).rows[0];
  if (!row)
    throw new Problem(
      403,
      "Pending change and assigned independent reviewer required",
    );
  const update = async (sql: string, args: unknown[]) => {
    if ((await db.query(sql, args)).rowCount !== 1)
      throw new Problem(409, "Photo changed. Reload and review again.");
  };
  if (decision === "approve") {
    const op = row.operation;
    if (Boolean(row.removed_at) !== (op === "restore"))
      throw new Problem(409, "Photo status changed");
    if (op === "primary" || op === "restore")
      requirePublicPermission(row.licence);
    if (op === "primary") {
      await db.query(
        "UPDATE part_media SET is_primary=false WHERE part_id=$1 AND is_primary",
        [part],
      );
      await update("UPDATE part_media SET is_primary=true WHERE id=$1", [
        row.media_id,
      ]);
    } else if (op === "restore") {
      await update(
        "UPDATE part_media SET removed_at=NULL WHERE id=$1 AND (SELECT count(*) FROM part_media WHERE part_id=$2 AND removed_at IS NULL)<12",
        [row.media_id, part],
      );
    } else {
      await update(
        "UPDATE part_media SET removed_at=now(),is_primary=false WHERE id=$1",
        [row.media_id],
      );
      if (op === "replace") {
        requirePublicPermission(row.new_licence);
        await update(
          "UPDATE part_media SET approved_at=now(),reviewer=$2,is_primary=$3 WHERE id=$1 AND approved_at IS NULL",
          [row.replacement, user, row.is_primary],
        );
        await audit(ctx, "approve-media", row.replacement);
      }
    }
  } else if (row.replacement) {
    await update(
      "UPDATE part_media SET removed_at=now() WHERE id=$1 AND approved_at IS NULL",
      [row.replacement],
    );
  }
  await update(
    "UPDATE photo_changes SET decision=$2,decided_by=$3,decided_at=now() WHERE id=$1 AND decision IS NULL",
    [id, decision, user],
  );
  await audit(ctx, decision + "-photo-" + row.operation, row.media_id);
  return { id };
}

export async function assignPhotoReviewer(
  ctx: Context,
  f: Record<string, unknown>,
) {
  platform(ctx, "admin");
  const id = uuid.parse(f.id);
  const reviewer = z.string().min(1).max(256).parse(f.reviewer);
  const result = await ctx.db.query(
    `INSERT INTO photo_reviewers(part_id,reviewer,assigned_by)
 SELECT p.id,$2,$3 FROM parts p WHERE p.id=$1 AND p.owner_org=$4 AND p.state='published'
 AND p.reviewer IS NULL AND p.contributor<>$2 AND $2<>$3 AND EXISTS(
 SELECT 1 FROM users u JOIN platform_roles r ON r.user_id=u.id WHERE u.id=$2 AND NOT u.suspended AND r.role IN ('admin','verifier'))
 ON CONFLICT DO NOTHING RETURNING part_id`,
    [id, reviewer, ctx.user, ctx.org],
  );
  if (!result.rowCount)
    throw new Problem(
      409,
      "Choose a different active verifier for an unassigned published part.",
    );
  await audit(ctx, "assign-photo-reviewer", id);
  return { id };
}

// The upload route calls this inside its insert transaction. A failed replacement
// rolls back both operations and leaves the original draft intact.
export async function managePhotoDraft(
  ctx: Context,
  f: Record<string, unknown>,
  replacementId?: string,
) {
  platform(ctx, "admin");
  memberRole(ctx, [
    "owner",
    "inventory",
    "annotator",
    "manufacturer_rep",
    "org_admin",
  ]);
  const id = uuid.parse(f.id),
    part = uuid.parse(f.part);
  const action = replacementId
    ? "replace"
    : z.enum(["remove", "restore"]).parse(f.operation);
  await lockPhotos(ctx, part);
  const result = await ctx.db.query(
    `UPDATE part_media m
 SET removed_at=CASE WHEN $5='restore' THEN NULL ELSE now() END
 FROM parts p WHERE p.id=m.part_id AND p.id=$2 AND m.id=$1 AND p.owner_org=$3 AND m.owner_org=$3
 AND p.state IN ('draft','needs_correction','verified','published')
 AND m.contributor=$4 AND m.reviewer IS NULL AND m.approved_at IS NULL AND NOT m.is_primary
 AND NOT EXISTS (SELECT 1 FROM photo_changes c WHERE c.replacement=m.id)
 AND (m.removed_at IS NOT NULL)=($5='restore')
 AND ($5<>'restore' OR (SELECT count(*) FROM part_media WHERE part_id=p.id AND removed_at IS NULL)<12)
 RETURNING m.id`,
    [id, part, ctx.org, ctx.user, action],
  );
  if (!result.rowCount)
    throw new Problem(
      409,
      "Draft unavailable or image limit reached. Refresh and check the selected photo.",
    );
  await audit(ctx, action + "-photo-draft", id);
  if (replacementId)
    await audit(ctx, "replacement-draft-for-" + id, replacementId);
  return { id };
}
