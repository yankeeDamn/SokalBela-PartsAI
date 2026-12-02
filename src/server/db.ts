import pg from "pg";
import type { PoolClient } from "pg";
let cached: pg.Pool | undefined;
export function pool() {
  if (!process.env.DATABASE_URL)
    throw new Error("Workspace database is not configured");
  return (cached ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 10000,
    statement_timeout: 8000,
  }));
}
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function transaction<T>(fn: (db: PoolClient) => Promise<T>) {
  const db = await pool().connect();
  try {
    await db.query("BEGIN");
    const value = await fn(db);
    await db.query("COMMIT");
    return value;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
export type Context = {
  db: PoolClient;
  user: string;
  org: string;
  role: string;
  kind: string;
  grants: string[];
};
export async function asMember<T>(
  user: string,
  org: string,
  fn: (ctx: Context) => Promise<T>,
) {
  return transaction(async (db) => {
    const m = await db.query(
      "SELECT m.role,o.kind FROM organization_memberships m JOIN organizations o ON o.id=m.org_id JOIN users u ON u.id=m.user_id WHERE m.user_id=$1 AND m.org_id=$2 AND NOT u.suspended",
      [user, org],
    );
    if (!m.rowCount) throw new Problem(403, "Organization access denied");
    await db.query(
      "SELECT set_config('parts.actor',$1,true),set_config('parts.org',$2,true)",
      [user, org],
    );
    const grants = await db.query(
      "SELECT role FROM platform_roles WHERE user_id=$1",
      [user],
    );
    return fn({
      db,
      user,
      org,
      ...m.rows[0],
      grants: grants.rows.map((r) => r.role),
    });
  });
}
export function platform(ctx: Context, role: string) {
  if (!ctx.grants.includes("admin") && !ctx.grants.includes(role))
    throw new Problem(403, "Platform permission required");
}
export function memberRole(ctx: Context, roles: string[]) {
  if (!roles.includes(ctx.role))
    throw new Problem(403, "Organization permission required");
}
export async function audit(ctx: Context, action: string, subject: string) {
  await ctx.db.query(
    "INSERT INTO audit_logs(actor,org_id,action,subject) VALUES($1,$2,$3,$4)",
    [ctx.user, ctx.org, action, subject],
  );
}
