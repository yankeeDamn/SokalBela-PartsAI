import { z } from "zod";
import { requireUser } from "@/server/auth";
import { asMember, platform, Problem } from "@/server/db";
import { body, failure, json, throttle } from "@/server/http";
import { epcAction } from "@/server/epc";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await throttle("epc-image:" + user.id, 5);
    const org = z.uuid().parse(req.headers.get("x-organization"));
    await asMember(user.id, org, async (ctx) => platform(ctx, "admin"));
    const fields = await body(req, 7600000);
    if (
      ![
        "import",
        "replace-image",
        "save-replacement-draft",
        "finish-replacement-draft",
      ].includes(String(fields.operation))
    )
      throw new Problem(400, "Only assembly image uploads are supported");
    return json(
      await asMember(user.id, org, async (ctx) => {
        platform(ctx, "admin");
        return epcAction(ctx, fields, true);
      }),
    );
  } catch (error) {
    return failure(error);
  }
}
