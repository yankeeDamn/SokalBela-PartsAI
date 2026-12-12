import {
  managePhotoDraft,
  requestPhoto,
  decidePhoto,
  assignPhotoReviewer,
} from "./photo-changes";
import { platform, audit, asMember, Problem, type Context } from "./db";
import {
  draft,
  draftSchema,
  review,
  short,
  uuid,
  note,
  requirePublicPermission,
} from "./catalogue";
import { imports } from "./imports";
import {
  optionalColumns,
  requiredColumns,
} from "@/modules/digitisation/import-preflight";
import { serviceEnquiry } from "./commercial";
import { command } from "./procurement";
import { foundation, foundationOps } from "./foundation";
import { categoryManagement } from "./category-management";
import { manufacturerManagement } from "./manufacturer-management";
import { managePart } from "./parts-management";
import { directPublish } from "./direct-publication";
import { epcAction } from "./epc";
import { bulkReview } from "./bulk-review";
export async function act(
  ctx: Context,
  op: string,
  f: Record<string, unknown>,
) {
  const { db, org } = ctx;
  if (op === "epc") return epcAction(ctx, f);
  if (op === "bulk-review") return bulkReview(ctx, f);
  if (op === "manage-category") return categoryManagement(ctx, f);
  if (op === "manage-manufacturer") return manufacturerManagement(ctx, f);
  if (op === "manage-part") return managePart(ctx, f);
  if (op === "admin-direct-publish") return directPublish(ctx, f);
  if (["request-service", "quote-service", "close-service"].includes(op))
    return serviceEnquiry(ctx, op, f);
  if (foundationOps.includes(op)) return foundation(ctx, op, f);
  if (op === "assign-photo-reviewer") return assignPhotoReviewer(ctx, f);
  if (op === "manage-photo-draft") return managePhotoDraft(ctx, f);
  if (op === "request-photo") return requestPhoto(ctx, f);
  if (op === "decide-photo") return decidePhoto(ctx, f);
  if (op === "approve-media") {
    platform(ctx, "verifier");
    const id = uuid.parse(f.id);
    const evidence = await db.query<{ licence: string }>(
      "SELECT m.licence FROM part_media m JOIN parts p ON p.id=m.part_id WHERE m.id=$1 AND photo_reviewer(p)=$2 AND m.contributor<>$2 AND m.approved_at IS NULL AND m.removed_at IS NULL AND NOT EXISTS(SELECT 1 FROM photo_changes c WHERE c.replacement=m.id) AND p.state IN ('under_review','verified','published')",
      [id, ctx.user],
    );
    if (!evidence.rowCount)
      throw new Problem(403, "Assigned independent reviewer required");
    requirePublicPermission(evidence.rows[0].licence);
    const result = await db.query(
      "UPDATE part_media m SET approved_at=now(),reviewer=$2 FROM parts p WHERE m.part_id=p.id AND m.id=$1 AND p.state IN ('under_review','verified','published') AND photo_reviewer(p)=$2 AND m.contributor<>$2 AND m.approved_at IS NULL AND m.removed_at IS NULL AND NOT EXISTS(SELECT 1 FROM photo_changes c WHERE c.replacement=m.id) RETURNING m.id",
      [id, ctx.user],
    );
    if (!result.rowCount)
      throw new Problem(403, "Assigned independent reviewer required");
    await audit(ctx, "approve-media", id);
    return { id };
  }
  if (["manufacturer", "category", "vehicle"].includes(op)) {
    platform(ctx, "catalogue");
    const name = short.parse(f.name);
    let result;
    if (op === "vehicle")
      result = await db.query(
        "INSERT INTO vehicle_models(manufacturer_id,name) VALUES($1,$2) RETURNING id",
        [uuid.parse(f.manufacturer), name],
      );
    else
      result = await db.query(
        op === "manufacturer"
          ? "INSERT INTO manufacturers(name) VALUES($1) RETURNING id"
          : "INSERT INTO categories(name) VALUES($1) RETURNING id",
        [name],
      );
    await audit(ctx, op, result.rows[0].id);
    return result.rows[0];
  }
  if (op === "draft") return draft(ctx, draftSchema.parse(f));
  if (op === "review")
    return review(
      ctx,
      uuid.parse(f.id),
      short.parse(f.step),
      String(f.evidence ?? ""),
      String(f.reviewer ?? ""),
    );
  if (["import", "process-import", "retry-import-row"].includes(op))
    return imports(ctx, op, f);
  if (op === "identify") {
    const r = await db.query(
      "INSERT INTO identifications(org_id,markings) VALUES($1,$2) RETURNING id",
      [org, note.parse(f.markings)],
    );
    await audit(ctx, "identify", r.rows[0].id);
    return r.rows[0];
  }
  return command(ctx, op, f);
}
export const quoteProjection = `q.id,q.rfq_id,q.supplier,s.name AS supplier_name,s.verified AS supplier_verified,q.unit_paise,q.quantity AS available_quantity,r.quantity AS requested_quantity,q.tax_bps,q.discount_bps,q.shipping_paise,q.currency,
 round(q.unit_paise::numeric*r.quantity*(1-q.discount_bps::numeric/10000)*(1+q.tax_bps::numeric/10000))+q.shipping_paise AS total_paise,q.valid_until,q.delivery_days,q.warranty,q.terms`;
export async function snapshot(user: string, org: string, assembly?: string) {
  return asMember(user, org, async (ctx) => {
    const { db } = ctx;
    const admin = ctx.grants.some((r) => ["admin", "catalogue"].includes(r));
    const reviewer = ctx.grants.includes("verifier") || admin;
    const list = async (sql: string, args: unknown[] = []) =>
      (await db.query(sql, args)).rows;
    return {
      role: ctx.role,
      kind: ctx.kind,
      grants: ctx.grants,
      media: await list(
        "SELECT id,part_id,view_type,attribution,licence,approved_at FROM part_media WHERE owner_org=$1 OR EXISTS(SELECT 1 FROM parts WHERE parts.id=part_media.part_id AND parts.reviewer=$2) ORDER BY created_at DESC LIMIT 100",
        [org, user],
      ),
      parts: await list(
        "SELECT p.id,p.name,p.original_number,p.state,p.reviewer,p.contributor,p.source,p.permission,p.owner_org,m.name AS manufacturer,c.name AS category FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id JOIN categories c ON c.id=p.category_id WHERE p.state<>'published' AND (p.owner_org=$1 OR p.reviewer=$2 OR platform_access('catalogue')) AND ($3='' OR strpos(p.source,' · Assembly '||$3||' · Item ')>0) ORDER BY p.created_at DESC LIMIT 50",
        [org, user, assembly ?? ""],
      ),
      listings: await list(
        "SELECT l.id,p.id AS part_id,p.name,p.original_number,m.name AS manufacturer,p.state,l.stock,l.unit_paise,l.updated_at,l.updated_at<now()-interval '7 days' AS stale FROM listings l JOIN parts p ON p.id=l.part_id JOIN manufacturers m ON m.id=p.manufacturer_id WHERE l.supplier=$1 ORDER BY (p.state='published' AND l.updated_at<now()-interval '7 days') DESC,l.updated_at DESC,l.id LIMIT 50",
        [org],
      ),
      rfqs: await list(
        "SELECT r.id,p.name,r.region,r.quantity,r.status,r.required_by,r.requirements,r.quote_deadline,(r.quote_deadline IS NULL OR r.quote_deadline>=current_date) AS quoting_open FROM rfqs r JOIN parts p ON p.id=r.part_id ORDER BY r.created_at DESC LIMIT 50",
      ),
      quotes: await list(
        "SELECT " +
          quoteProjection +
          ",q.valid_until>=current_date AS within_validity" +
          " FROM quotations q JOIN organizations s ON s.id=q.supplier JOIN rfqs r ON r.id=q.rfq_id ORDER BY q.created_at DESC LIMIT 50",
      ),
      orders: await list(
        "SELECT o.id,o.rfq_id,o.quote_id,o.status,o.created_at,p.name AS part_name,r.quantity FROM purchase_orders o LEFT JOIN rfqs r ON r.id=o.rfq_id LEFT JOIN parts p ON p.id=r.part_id ORDER BY o.created_at DESC LIMIT 50",
      ),
      jobs: await list(
        "SELECT j.id,j.created_at,count(*) FILTER(WHERE r.status='pending') AS pending,count(*) FILTER(WHERE r.status='error') AS errors,count(*) FILTER(WHERE r.status='draft') AS drafts FROM import_jobs j JOIN import_rows r ON r.job_id=j.id WHERE org_id=$1 GROUP BY j.id ORDER BY j.created_at DESC LIMIT 20",
        [org],
      ),
      errors: await list(
        `SELECT r.job_id,r.row_no,r.message,
          CASE WHEN j.actor=$2 THEN
            (SELECT jsonb_object_agg(key,value) FROM jsonb_each(r.payload)
             WHERE key=ANY($3::text[]))
          END AS correction
         FROM import_rows r JOIN import_jobs j ON j.id=r.job_id
         WHERE j.org_id=$1 AND r.status='error'
         ORDER BY r.job_id,r.row_no LIMIT 50`,
        [org, user, [...requiredColumns, ...optionalColumns]],
      ),
      identifications: await list(
        "SELECT id,markings,created_at FROM identifications ORDER BY created_at DESC LIMIT 25",
      ),
      suppliers: admin
        ? await list(
            "SELECT o.id,o.name,o.region,e.reference,e.contact FROM supplier_evidence e JOIN organizations o ON o.id=e.org_id WHERE NOT o.verified ORDER BY e.updated_at LIMIT 50",
          )
        : [],
      reviewers: admin
        ? await list(
            "SELECT DISTINCT u.id,u.name FROM platform_roles r JOIN users u ON u.id=r.user_id WHERE r.role IN ('admin','verifier') AND NOT u.suspended ORDER BY u.name LIMIT 50",
          )
        : [],
      reviewHistory: reviewer
        ? await list(
            "SELECT part_id,decision,evidence,created_at FROM reviews ORDER BY created_at DESC LIMIT 25",
          )
        : [],
      audit: ctx.grants.includes("admin")
        ? await list(
            "SELECT action,subject,created_at FROM audit_logs ORDER BY id DESC LIMIT 30",
          )
        : [],
    };
  });
}
