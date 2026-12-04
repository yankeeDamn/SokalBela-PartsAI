import { z } from "zod";
import { audit, memberRole, platform, Problem, type Context } from "./db";
import { uuid, note } from "./catalogue";

export const services = {
  digitisation: {
    name: "Catalogue digitisation",
    detail:
      "Request a quote for turning authorized PDFs and spreadsheets into reviewable part records.",
  },
  "supplier-support": {
    name: "Supplier onboarding support",
    detail:
      "Get help mapping listings to published parts and setting up your supplier workspace.",
  },
  "enterprise-data": {
    name: "Enterprise data access",
    detail:
      "Register interest in a rights-reviewed data project. API access is planned.",
  },
} as const;

export async function serviceEnquiry(
  ctx: Context,
  op: string,
  fields: Record<string, unknown>,
) {
  const { db, org, user } = ctx;
  if (op === "request-service") {
    memberRole(ctx, ["owner"]);
    const service = z
      .enum(["digitisation", "supplier-support", "enterprise-data"])
      .parse(fields.service);
    const brief = note.parse(fields.brief);
    const { rows } = await db.query(
      "INSERT INTO service_enquiries(org_id,actor,service,brief) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id",
      [org, user, service, brief],
    );
    if (!rows.length) {
      const existing = await db.query(
        "SELECT id,brief FROM service_enquiries WHERE org_id=$1 AND service=$2 AND status<>'closed'",
        [org, service],
      );
      if (existing.rows[0]?.brief === brief) return { id: existing.rows[0].id };
      throw new Problem(
        409,
        "An enquiry for this service is already open. Refresh to see it.",
      );
    }
    await audit(ctx, op, rows[0].id);
    return rows[0];
  }
  platform(ctx, "admin");
  const id = uuid.parse(fields.id);
  const result =
    op === "quote-service"
      ? await db.query(
          "UPDATE service_enquiries SET status='quoted',fee_inr=$2,proposal=$3,updated_at=now() WHERE id=$1 AND status='requested' RETURNING id",
          [
            id,
            z
              .string()
              .regex(/^\d{1,10}(\.\d{1,2})?$/)
              .parse(fields.fee),
            note.parse(fields.proposal),
          ],
        )
      : await db.query(
          "UPDATE service_enquiries SET status='closed',updated_at=now() WHERE id=$1 AND status<>'closed' RETURNING id",
          [id],
        );
  if (!result.rowCount)
    throw new Problem(
      409,
      "Enquiry unavailable or already updated. Refresh to see its status.",
    );
  await audit(ctx, op, id);
  return result.rows[0];
}
export function ownEnquiries(ctx: Context) {
  memberRole(ctx, ["owner"]);
  return ctx.db.query(
    "SELECT id,service,brief,status,fee_inr,proposal FROM service_enquiries WHERE org_id=$1 ORDER BY updated_at DESC,id LIMIT 100",
    [ctx.org],
  );
}
