import { z } from "zod";
import { requireUser } from "@/server/auth";
import { asMember } from "@/server/db";
import { json, body, failure, throttle } from "@/server/http";
import { studio } from "@/server/studio";
export async function POST(req: Request) {
  try {
    const u = await requireUser();
    await throttle(u.id, 80);
    const f = await body(req);
    return json(
      await asMember(
        u.id,
        z.uuid().parse(req.headers.get("x-organization")),
        (ctx) => studio(ctx, f),
      ),
    );
  } catch (e) {
    return failure(e);
  }
}
