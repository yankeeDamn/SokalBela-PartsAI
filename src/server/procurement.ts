import { z } from "zod";
import { audit, memberRole, platform, Problem, type Context } from "./db";
import { uuid, short, note } from "./catalogue";
const qty = z.coerce.number().int().min(1).max(1000000);
const money = z.coerce.number().int().min(0).max(1000000000);
function supplier(ctx: Context, roles: string[]) {
  memberRole(ctx, roles);
  if (ctx.kind !== "supplier")
    throw new Problem(403, "Supplier organization required");
}
function buyer(ctx: Context) {
  memberRole(ctx, ["owner", "procurement", "fleet_manager", "advisor"]);
  if (ctx.kind === "supplier")
    throw new Problem(403, "Buying organization required");
}
export async function command(
  ctx: Context,
  op: string,
  fields: Record<string, unknown>,
) {
  const { db, org, user } = ctx;
  let record;
  switch (op) {
    case "supplier-profile": {
      supplier(ctx, ["owner"]);
      const f = z.object({ reference: note, contact: short }).parse(fields);
      await db.query(
        "INSERT INTO supplier_evidence(org_id,reference,contact) VALUES($1,$2,$3) ON CONFLICT(org_id) DO UPDATE SET reference=excluded.reference,contact=excluded.contact,updated_at=now()",
        [org, f.reference, f.contact],
      );
      await db.query("UPDATE organizations SET verified=false WHERE id=$1", [
        org,
      ]);
      record = { id: org };
      break;
    }
    case "approve-supplier": {
      platform(ctx, "catalogue");
      const id = uuid.parse(fields.id);
      record = (
        await db.query(
          "UPDATE organizations SET verified=true WHERE id=$1 AND kind='supplier' AND created_by<>$2 AND NOT EXISTS(SELECT 1 FROM organization_memberships m WHERE m.org_id=$1 AND m.user_id=$2) AND EXISTS(SELECT 1 FROM supplier_evidence e WHERE e.org_id=$1) RETURNING id",
          [id, user],
        )
      ).rows[0];
      break;
    }
    case "listing": {
      supplier(ctx, ["owner", "inventory"]);
      const f = z
        .object({
          part: uuid,
          stock: z.coerce.number().int().min(0).max(1000000),
          price: money,
        })
        .parse(fields);
      record = (
        await db.query(
          "INSERT INTO listings(supplier,part_id,stock,unit_paise) SELECT $1,id,$3,$4 FROM parts WHERE id=$2 AND state='published' ON CONFLICT(supplier,part_id) DO UPDATE SET stock=excluded.stock,unit_paise=excluded.unit_paise,updated_at=now() RETURNING id",
          [org, f.part, f.stock, f.price],
        )
      ).rows[0];
      break;
    }
    case "rfq": {
      buyer(ctx);
      const f = z
        .object({
          part: uuid,
          quantity: qty,
          region: short,
          requirements: z.string().max(600).default(""),
          deadline: z.union([z.iso.date(), z.literal("")]).optional(),
          requiredBy: z.union([z.iso.date(), z.literal("")]).optional(),
        })
        .parse(fields);
      record = (
        await db.query(
          "INSERT INTO rfqs(buyer,part_id,quantity,region,requirements,required_by,quote_deadline) SELECT $1,id,$3,$4,$5,$6,$7 FROM parts WHERE id=$2 AND state='published' AND ($7::date IS NULL OR $7>=current_date) RETURNING id",
          [
            org,
            f.part,
            f.quantity,
            f.region,
            f.requirements,
            f.requiredBy || null,
            f.deadline || null,
          ],
        )
      ).rows[0];
      if (record) await db.query("SELECT invite_suppliers($1)", [record.id]);
      break;
    }
    case "quote": {
      supplier(ctx, ["owner", "sales"]);
      const f = z
        .object({
          rfq: uuid,
          unit: money,
          quantity: qty,
          tax: z.coerce.number().int().min(0).max(10000),
          discount: z.coerce.number().int().min(0).max(10000).default(0),
          shipping: money,
          valid: z.iso.date(),
          days: z.coerce.number().int().min(0).max(730),
          warranty: note,
          terms: note,
        })
        .parse(fields);
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        f.rfq,
      ]);
      record = (
        await db.query(
          `INSERT INTO quotations(rfq_id,buyer,supplier,unit_paise,quantity,tax_bps,shipping_paise,valid_until,delivery_days,warranty,terms,discount_bps)
 SELECT r.id,r.buyer,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11 FROM rfqs r JOIN invitations i ON i.rfq_id=r.id AND i.supplier=$2
 WHERE r.id=$1 AND r.status IN ('open','quoted') AND (r.quote_deadline IS NULL OR r.quote_deadline>=current_date) AND $7::date>=current_date AND $4>=r.quantity AND EXISTS(SELECT 1 FROM organizations WHERE id=$2 AND verified)
 RETURNING id`,
          [
            f.rfq,
            org,
            f.unit,
            f.quantity,
            f.tax,
            f.shipping,
            f.valid,
            f.days,
            f.warranty,
            f.terms,
            f.discount,
          ],
        )
      ).rows[0];
      break;
    }
    case "accept": {
      buyer(ctx);
      const id = uuid.parse(fields.id);
      const q = (
        await db.query("SELECT * FROM quotations WHERE id=$1 AND buyer=$2", [
          id,
          org,
        ])
      ).rows[0];
      if (!q) throw new Problem(404, "Quotation unavailable");
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        q.rfq_id,
      ]);
      const previous = (
        await db.query(
          "SELECT id,quote_id FROM purchase_orders WHERE rfq_id=$1 AND buyer=$2",
          [q.rfq_id, org],
        )
      ).rows[0];
      if (previous) {
        if (previous.quote_id === id) return { id: previous.id };
        throw new Problem(409, "RFQ already awarded");
      }
      record = (
        await db.query(
          `INSERT INTO purchase_orders(rfq_id,quote_id,buyer,supplier) SELECT r.id,q.id,q.buyer,q.supplier FROM quotations q JOIN rfqs r ON r.id=q.rfq_id JOIN organizations o ON o.id=q.supplier WHERE q.id=$1 AND q.buyer=$2 AND r.status IN ('open','quoted') AND q.valid_until>=current_date AND o.verified RETURNING id`,
          [id, org],
        )
      ).rows[0];
      if (record) {
        await db.query("UPDATE rfqs SET status='accepted' WHERE id=$1", [
          q.rfq_id,
        ]);
        await db.query(
          "INSERT INTO order_events(order_id,actor,status) VALUES($1,$2,'confirmed')",
          [record.id, user],
        );
      }
      break;
    }
    case "order-status": {
      const f = z
        .object({
          id: uuid,
          status: z.enum([
            "processing",
            "dispatched",
            "delivered",
            "received",
            "disputed",
            "cancelled",
          ]),
        })
        .parse(fields);
      const o = (
        await db.query("SELECT * FROM purchase_orders WHERE id=$1 FOR UPDATE", [
          f.id,
        ])
      ).rows[0];
      if (!o) throw new Problem(404, "Order unavailable");
      const states: Record<string, string[]> = {
        processing: ["confirmed"],
        dispatched: ["processing"],
        delivered: ["dispatched"],
        received: ["delivered"],
        disputed: ["confirmed", "processing", "dispatched", "delivered"],
        cancelled: ["confirmed"],
      };
      if (!states[f.status].includes(o.status))
        throw new Problem(409, "Order cannot move to this state");
      if (["received", "disputed", "cancelled"].includes(f.status)) {
        buyer(ctx);
        if (o.buyer !== org) throw new Problem(403, "Buyer action required");
      } else {
        supplier(ctx, ["owner", "sales"]);
        if (o.supplier !== org)
          throw new Problem(403, "Supplier action required");
      }
      await db.query("UPDATE purchase_orders SET status=$1 WHERE id=$2", [
        f.status,
        f.id,
      ]);
      await db.query(
        "INSERT INTO order_events(order_id,actor,status) VALUES($1,$2,$3)",
        [f.id, user, f.status],
      );
      record = { id: f.id };
      break;
    }
    default:
      throw new Problem(404, "Unknown procurement action");
  }
  if (!record)
    throw new Problem(409, "Record unavailable or ineligible for this action");
  await audit(ctx, op, record.id);
  return record;
}
