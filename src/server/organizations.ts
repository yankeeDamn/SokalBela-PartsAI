import { z } from "zod";
import { transaction, pool, asMember, memberRole, audit, Problem } from "./db";
const short = z.string().trim().min(1).max(160);
export async function createOrg(user: string, fields: Record<string, unknown>) {
  const f = z
    .object({
      name: short,
      kind: z.enum(["workshop", "fleet", "supplier"]),
      region: short,
    })
    .parse(fields);
  return transaction(async (db) => {
    const r = await db.query(
      "INSERT INTO organizations(name,kind,region,created_by) VALUES($1,$2,$3,$4) RETURNING id",
      [f.name, f.kind, f.region, user],
    );
    const org = r.rows[0].id;
    await db.query(
      "INSERT INTO organization_memberships(user_id,org_id,role) VALUES($1,$2,'owner')",
      [user, org],
    );
    await db.query(
      "SELECT set_config('parts.actor',$1,true),set_config('parts.org',$2,true)",
      [user, org],
    );
    await db.query(
      "INSERT INTO audit_logs(actor,org_id,action,subject) VALUES($1,$2,'create-organization',$2::uuid::text)",
      [user, org],
    );
    return { id: org };
  });
}

export async function memberships(user: string) {
  return (
    await pool().query(
      "SELECT o.id,o.name,o.kind,o.region,m.role FROM organization_memberships m JOIN organizations o ON o.id=m.org_id WHERE m.user_id=$1 ORDER BY o.name LIMIT 100",
      [user],
    )
  ).rows;
}
export async function invitations(user: string) {
  return transaction(async (db) => {
    await db.query("SELECT set_config('parts.actor',$1,true)", [user]);
    return (
      await db.query(
        "SELECT i.id,o.name,i.role FROM organization_invitations i JOIN organizations o ON o.id=i.org_id WHERE recipient=$1 AND accepted_at IS NULL AND expires_at>now()",
        [user],
      )
    ).rows;
  });
}
export async function invite(
  user: string,
  org: string,
  fields: Record<string, unknown>,
) {
  return asMember(user, org, async (ctx) => {
    memberRole(ctx, ["owner"]);
    const role = z
      .enum([
        "advisor",
        "procurement",
        "fleet_manager",
        "staff",
        "sales",
        "inventory",
        "mechanic",
        "readonly",
        "org_admin",
        "annotator",
        "manufacturer_rep",
      ])
      .parse(fields.role);
    if (["sales", "inventory"].includes(role) && ctx.kind !== "supplier")
      throw new Problem(400, "Choose a role for this organization");
    const target = short.parse(fields.user);
    const result = await ctx.db.query(
      "INSERT INTO organization_invitations(org_id,recipient,role,inviter) SELECT $1,id,$3,$4 FROM users WHERE id=$2 AND NOT suspended RETURNING id",
      [org, target, role, user],
    );
    if (!result.rowCount) throw new Problem(400, "Recipient unavailable");
    await audit(ctx, "invite", target);
    return result.rows[0];
  });
}
export async function acceptInvite(user: string, id: string) {
  return transaction(async (db) => {
    await db.query("SELECT set_config('parts.actor',$1,true)", [user]);
    const r = await db.query(
      "UPDATE organization_invitations SET accepted_at=now() WHERE id=$1 AND recipient=$2 AND accepted_at IS NULL AND expires_at>now() RETURNING org_id,role",
      [id, user],
    );
    if (!r.rowCount) throw new Problem(404, "Invitation unavailable");
    const i = r.rows[0];
    await db.query(
      "INSERT INTO organization_memberships(user_id,org_id,role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [user, i.org_id, i.role],
    );
    await db.query("SELECT set_config('parts.org',$1,true)", [i.org_id]);
    await db.query(
      "INSERT INTO audit_logs(actor,org_id,action,subject) VALUES($1,$2,'accept-invite',$3)",
      [user, i.org_id, id],
    );
    return { id: i.org_id };
  });
}
