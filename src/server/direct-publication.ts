import { note, uuid } from "./catalogue";
import { audit, platform, Problem, type Context } from "./db";

// A status note is not evidence of public display permission.
export function requirePublicPermission(value: string) {
  const permission = note.parse(value);
  if (
    /\b(internal|testing|test only|private|pending|unknown|unconfirmed|not authorized|no permission)\b/i.test(
      permission,
    )
  )
    throw new Problem(409, "Confirmed public display permission required");
  return permission;
}

export async function directPublish(
  ctx: Context,
  fields: Record<string, unknown>,
) {
  platform(ctx, "admin");
  const id = uuid.parse(fields.id);
  if (fields.confirmation !== "PUBLISH")
    throw new Problem(400, "Type PUBLISH to confirm identity publication");
  const permission = requirePublicPermission(String(fields.permission ?? ""));
  const result = await ctx.db.query(
    "SELECT id,manufacturer_id,normalized_number FROM parts WHERE id=$1 AND owner_org=$2 AND state IN ('draft','submitted') AND reviewer IS NULL FOR UPDATE",
    [id, ctx.org],
  );
  if (!result.rowCount)
    throw new Problem(409, "Only unassigned drafts in this workspace qualify");
  const p = result.rows[0];
  const duplicate = await ctx.db.query(
    "SELECT 1 FROM parts WHERE manufacturer_id=$1 AND normalized_number=$2 AND state='published' AND id<>$3",
    [p.manufacturer_id, p.normalized_number, id],
  );
  if (duplicate.rowCount)
    throw new Problem(409, "Published reference collision requires resolution");
  // No reviewer, review row, media or technical claim approval is created.
  // reviewed_at records the identity decision time for existing consumers.
  await ctx.db.query(
    "UPDATE parts SET state='published',permission=$2,reviewed_at=now() WHERE id=$1",
    [id, permission],
  );
  await audit(ctx, "admin-direct-publish", id);
  return { id, state: "published", independently_reviewed: false };
}
