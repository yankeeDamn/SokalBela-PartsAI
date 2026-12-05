import { z } from "zod";
import { requireUser } from "@/server/auth";
import { asMember, pool, Problem } from "@/server/db";
import { exactSuppliers } from "@/server/supplier-discovery";
import { details } from "@/server/discovery";
import { search, uuid } from "@/server/catalogue";
import { createOrg, invite, acceptInvite } from "@/server/organizations";
import { snapshot, act, quoteProjection } from "@/server/workspace";
import { body, json, failure, throttle } from "@/server/http";
type Args = { params: Promise<{ path: string[] }> };
export const dynamic = "force-dynamic";
export async function GET(req: Request, { params }: Args) {
  try {
    const { path } = await params;
    const [key, id, sub] = path;
    const url = new URL(req.url);
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(10000)
      .parse(url.searchParams.get("offset") ?? 0);
    if (["parts", "manufacturers", "vehicles", "categories"].includes(key)) {
      await throttle("public-catalogue", 1200);
      if (key === "parts" && id === "search" && path.length === 2)
        return json(
          await search(
            url.searchParams.get("q") ?? "",
            url.searchParams.get("category"),
            offset,
            url.searchParams.get("brand") ?? "",
          ),
        );
      if (key === "parts" && sub === "suppliers" && path.length === 3) {
        const rows = await exactSuppliers(uuid.parse(id));
        if (rows === null)
          throw new Problem(503, "Supplier directory unavailable");
        return json(rows);
      }
      if (
        key === "parts" &&
        (path.length === 2 ||
          (path.length === 3 &&
            ["compatibility", "alternatives"].includes(sub)))
      ) {
        const part = await details(id);
        if (!part) throw new Problem(404, "Part unavailable");
        const compatibility = part.claims.filter(
          (c) => c.kind === "compatibility",
        );
        if (sub === "compatibility") return json(compatibility);
        if (sub === "alternatives")
          return json(part.claims.filter((c) => c.kind === "alternative"));
        return json({
          ...part,
          fitment: compatibility.length
            ? "Verified for listed vehicle models"
            : "Unverified",
        });
      }
      const sql: Record<string, string> = {
        manufacturers:
          "SELECT id,name FROM manufacturers WHERE archived_at IS NULL",
        categories: "SELECT id,name FROM categories WHERE archived_at IS NULL",
        vehicles:
          "SELECT id,name,manufacturer_id FROM vehicle_models WHERE archived_at IS NULL",
      };
      if (path.length === 1 && sql[key])
        return json(
          (
            await pool().query(
              sql[key] + " ORDER BY name,id LIMIT 100 OFFSET $1",
              [offset],
            )
          ).rows,
        );
      throw new Problem(404, "Unknown resource");
    }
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
    return json(
      await asMember(user.id, org, async ({ db }) => {
        if (key === "rfqs" && sub === "quotes" && path.length === 3)
          return (
            await db.query(
              "SELECT " +
                quoteProjection +
                " FROM quotations q JOIN organizations s ON s.id=q.supplier JOIN rfqs r ON r.id=q.rfq_id WHERE q.rfq_id=$1 ORDER BY q.created_at DESC LIMIT 50",
              [uuid.parse(id)],
            )
          ).rows;
        if (!["rfqs", "orders"].includes(key) || path.length !== 2)
          throw new Problem(404, "Unknown resource");
        const sql =
          key === "rfqs"
            ? "SELECT id,part_id,quantity,region,status,requirements,required_by FROM rfqs WHERE id=$1"
            : "SELECT id,rfq_id,quote_id,status,created_at FROM purchase_orders WHERE id=$1";
        const r = await db.query(sql, [uuid.parse(id)]);
        if (!r.rowCount) throw new Problem(404, "Record unavailable");
        return r.rows[0];
      }),
    );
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
