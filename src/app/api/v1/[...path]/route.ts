import { z } from "zod";
import { requireUser } from "@/server/auth";
import { asMember, pool, Problem } from "@/server/db";
import { search, uuid } from "@/server/catalogue";
import { createOrg, invite, acceptInvite } from "@/server/organizations";
import { snapshot, act } from "@/server/workspace";
import { body, json, failure, throttle } from "@/server/http";
type Args = { params: Promise<{ path: string[] }> };
export const dynamic = "force-dynamic";
export async function GET(req: Request, { params }: Args) {
  try {
    const { path } = await params;
    const [key, id, sub] = path;
    const user = await requireUser();
    await throttle(user.id, 180);
    if (key === "organizations" && path.length === 1)
      return json(
        (
          await pool().query(
            "SELECT o.id,o.name,o.kind,o.verified,o.region,m.role FROM organization_memberships m JOIN organizations o ON o.id=m.org_id WHERE m.user_id=$1 ORDER BY o.name LIMIT 100",
            [user.id],
          )
        ).rows,
      );
    const org = uuid.parse(req.headers.get("x-organization"));
    if (key === "workspace" && path.length === 1)
      return json(await snapshot(user.id, org));
    throw new Problem(404, "Unknown resource");
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request, { params }: Args) {
  try {
    const user = await requireUser();
    await throttle(user.id, 80);
    const f = await body(req);
    const { path } = await params;
    const route = path.join("/");
    if (route === "invitations/accept")
      return json(await acceptInvite(user.id, z.uuid().parse(f.id)));
    if (route === "invitations")
      return json(
        await invite(
          user.id,
          z.uuid().parse(req.headers.get("x-organization")),
          f,
        ),
      );
    if (route === "organizations")
      return json(await createOrg(user.id, f), 201);
    const ops: Record<string, string> = {
      "parts/identify": "identify",
      "catalogue/import": "import",
      rfqs: "rfq",
      quotations: "quote",
    };
    let op = ops[route];
    if (path[0] === "workspace" && path.length === 2) op = path[1];
    else if (
      path[0] === "quotations" &&
      path.length === 3 &&
      path[2] === "accept"
    ) {
      op = "accept";
      f.id = path[1];
    }
    if (!op) throw new Problem(404, "Unknown resource");
    const org = uuid.parse(req.headers.get("x-organization"));
    return json(await asMember(user.id, org, (ctx) => act(ctx, op, f)), 200);
  } catch (e) {
    return failure(e);
  }
}
