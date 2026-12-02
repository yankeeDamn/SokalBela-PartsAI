import { z } from "zod";
import { requireUser } from "@/server/auth";
import { asMember, Problem } from "@/server/db";
import {
  createOrg,
  memberships,
  invite,
  acceptInvite,
} from "@/server/organizations";
import { body, json, failure, throttle } from "@/server/http";
type Args = { params: Promise<{ path: string[] }> };
export const dynamic = "force-dynamic";
export async function GET(req: Request, { params }: Args) {
  try {
    const route = (await params).path.join("/");
    const user = await requireUser();
    await throttle(user.id, 180);
    if (route === "organizations") return json(await memberships(user.id));
    if (route === "workspace")
      return json(
        await asMember(
          user.id,
          z.uuid().parse(req.headers.get("x-organization")),
          async (ctx) => ({ role: ctx.role, kind: ctx.kind }),
        ),
      );
    throw new Problem(404, "Unknown resource");
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request, { params }: Args) {
  try {
    const route = (await params).path.join("/");
    const user = await requireUser();
    await throttle(user.id, 80);
    const f = await body(req);
    if (route === "organizations")
      return json(await createOrg(user.id, f), 201);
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
    throw new Problem(404, "Unknown resource");
  } catch (e) {
    return failure(e);
  }
}
