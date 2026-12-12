import { z } from "zod";
import { audit, platform, Problem, type Context } from "./db";
import { note, short, uuid } from "./catalogue";

export const foundationOps = [
  "brand",
  "variant",
  "attribute",
  "add-claim",
  "approve-claim",
  "account-status",
];

export async function foundation(
  ctx: Context,
  op: string,
  f: Record<string, unknown>,
) {
  const { db, user, org } = ctx;
  let result;
  if (op === "brand") {
    platform(ctx, "catalogue");
    result = await db.query(
      "INSERT INTO brands(name,manufacturer_id) VALUES($1,$2) RETURNING id",
      [short.parse(f.name), uuid.parse(f.manufacturer)],
    );
  } else if (op === "variant") {
    platform(ctx, "catalogue");
    result = await db.query(
      "INSERT INTO vehicle_variants(model_id,name,market,source) VALUES($1,$2,'IN',$3) RETURNING id",
      [uuid.parse(f.model), short.parse(f.name), note.parse(f.source)],
    );
  } else if (op === "attribute") {
    platform(ctx, "catalogue");
    result = await db.query(
      "INSERT INTO category_attributes(category_id,name,unit) VALUES($1,$2,$3) RETURNING id",
      [uuid.parse(f.category), short.parse(f.name), short.parse(f.unit)],
    );
  } else if (op === "add-claim") {
    const v = z
      .object({
        part: uuid,
        kind: z.enum(["oem", "compatibility", "alternative", "specification"]),
        label: short,
        value: short,
        source: note,
        public_source: note,
        vehicle: z.union([uuid, z.literal("")]).optional(),
        alternative: z.union([uuid, z.literal("")]).optional(),
      })
      .parse(f);
    if (
      (v.kind === "compatibility" && !v.vehicle) ||
      (v.kind === "alternative" && (!v.alternative || v.alternative === v.part))
    )
      throw new Problem(400, "Select a distinct reference for the claim");
    result = await db.query(
      "INSERT INTO part_claims(part_id,kind,label,value,source,public_source,contributor,vehicle_model,alternative) SELECT id,$2,$3,$4,$5,$6,$7,$8,$9 FROM parts WHERE id=$1 AND owner_org=$10 AND contributor=$7 AND state IN ('draft','needs_correction') RETURNING id",
      [
        v.part,
        v.kind,
        v.label,
        v.value,
        v.source,
        v.public_source,
        user,
        v.vehicle || null,
        v.alternative || null,
        org,
      ],
    );
  } else if (op === "approve-claim") {
    platform(ctx, "verifier");
    result = await db.query(
      "UPDATE part_claims c SET reviewer=$2,approved_at=now() FROM parts p WHERE c.id=$1 AND c.part_id=p.id AND p.state='under_review' AND p.reviewer=$2 AND c.contributor<>$2 AND c.approved_at IS NULL RETURNING c.id",
      [uuid.parse(f.id), user],
    );
  } else if (op === "account-status") {
    platform(ctx, "admin");
    const target = short.parse(f.id);
    const status = z.enum(["suspend", "restore"]).parse(f.status);
    const reason = note.parse(f.reason);
    if (target === user)
      throw new Problem(403, "Cannot change your own account status");
    result = await db.query(
      "UPDATE users SET suspended=$2 WHERE id=$1 AND NOT EXISTS (SELECT 1 FROM platform_roles WHERE user_id=$1 AND role='admin') RETURNING id",
      [target, status === "suspend"],
    );
    if (result.rowCount) {
      await db.query('DELETE FROM user_sessions WHERE "userId"=$1', [target]);
      await audit(ctx, "account-" + status, target + " / " + reason);
      return result.rows[0];
    }
  }
  if (!result?.rowCount)
    throw new Problem(403, "Record unavailable or action not permitted");
  await audit(ctx, op, result.rows[0].id);
  return result.rows[0];
}

export async function foundationSnapshot(ctx: Context) {
  const { db, user, org } = ctx;
  const catalogue = ctx.grants.some((g) => ["admin", "catalogue"].includes(g));
  const admin = ctx.grants.includes("admin");
  const rows = async (sql: string, args: unknown[] = []) =>
    (await db.query(sql, args)).rows;
  return {
    catalogue,
    admin,
    verifier: admin || ctx.grants.includes("verifier"),
    manufacturers: await rows(
      "SELECT id,name FROM manufacturers WHERE archived_at IS NULL ORDER BY name LIMIT 250",
    ),
    categories: await rows(
      "SELECT id,name FROM categories WHERE archived_at IS NULL ORDER BY name LIMIT 250",
    ),
    brands: await rows(
      "SELECT b.id,b.name,m.name AS manufacturer FROM brands b LEFT JOIN manufacturers m ON m.id=b.manufacturer_id WHERE b.archived_at IS NULL ORDER BY b.name LIMIT 100",
    ),
    models: await rows(
      "SELECT v.id,v.name,m.name AS manufacturer FROM vehicle_models v JOIN manufacturers m ON m.id=v.manufacturer_id WHERE v.archived_at IS NULL AND m.archived_at IS NULL ORDER BY m.name,v.name,v.id LIMIT 250",
    ),
    variants: await rows(
      "SELECT v.id,v.name,v.source,m.name AS model FROM vehicle_variants v JOIN vehicle_models m ON m.id=v.model_id ORDER BY v.name LIMIT 100",
    ),
    attributes: await rows(
      "SELECT a.id,a.name,a.unit,c.name AS category FROM category_attributes a JOIN categories c ON c.id=a.category_id ORDER BY c.name,a.name LIMIT 100",
    ),
    claims: await rows(
      "SELECT c.id,c.kind,c.label,c.value,c.public_source,c.approved_at,p.name,p.reviewer,p.state,c.contributor FROM part_claims c JOIN parts p ON p.id=c.part_id WHERE p.owner_org=$1 OR p.reviewer=$2 OR platform_access('catalogue') ORDER BY c.id LIMIT 100",
      [org, user],
    ),
    photoChanges: await rows(
      `SELECT c.*,p.name,p.original_number, photo_reviewer(p) AS reviewer,m.attribution,m.licence,n.attribution AS new_source,n.licence AS new_rights,n.quality_warning
    FROM photo_changes c JOIN part_media m ON m.id=c.media_id JOIN parts p ON p.id=m.part_id LEFT JOIN part_media n ON n.id=c.replacement
    WHERE m.owner_org=$1 OR photo_reviewer(p)=$2 ORDER BY c.decision IS NULL DESC,c.requested_at DESC LIMIT 100`,
      [org, user],
    ),
    media: await rows(
      "SELECT m.id,m.part_id,m.view_type,m.attribution,m.licence,m.approved_at,m.dataset_rights,m.created_at,m.quality_warning,p.original_number,p.name,p.state,photo_reviewer(p) AS reviewer,m.contributor FROM part_media m JOIN parts p ON p.id=m.part_id WHERE (m.owner_org=$1 OR photo_reviewer(p)=$2 OR platform_access('catalogue')) AND m.removed_at IS NULL AND NOT EXISTS(SELECT 1 FROM photo_changes c WHERE c.replacement=m.id AND c.decision IS NULL) ORDER BY m.approved_at IS NULL DESC,m.created_at DESC LIMIT 100",
      [org, user],
    ),
    users: admin
      ? await rows(
          "SELECT u.id,u.name,u.suspended,EXISTS(SELECT 1 FROM platform_roles r WHERE r.user_id=u.id AND r.role='admin') AS protected FROM users u ORDER BY u.\"createdAt\" DESC LIMIT 100",
        )
      : [],
    organizations: admin
      ? await rows(
          "SELECT id,name,kind,region,verified FROM organizations ORDER BY created_at DESC LIMIT 100",
        )
      : [],
  };
}
