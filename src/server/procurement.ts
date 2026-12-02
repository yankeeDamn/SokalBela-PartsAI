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
    default:
      throw new Problem(404, "Unknown procurement action");
  }
  if (!record)
    throw new Problem(409, "Record unavailable or ineligible for this action");
  await audit(ctx, op, record.id);
  return record;
}
