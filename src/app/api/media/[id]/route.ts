import { z } from "zod";
import { requireUser } from "@/server/auth";
import { asMember, pool, Problem } from "@/server/db";
import { failure } from "@/server/http";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = z.uuid().parse((await params).id);
    const u = new URL(req.url);
    const field = u.searchParams.has("thumb") ? "thumbnail" : "image";
    const org = u.searchParams.get("org");
    const r = org
      ? await asMember(
          (await requireUser()).id,
          z.uuid().parse(org),
          async (ctx) =>
            (
              await ctx.db.query(
                "SELECT " + field + " AS bytes FROM part_media WHERE id=$1",
                [id],
              )
            ).rows[0],
        )
      : (
          await pool().query(
            "SELECT m." +
              field +
              " AS bytes FROM part_media m JOIN parts p ON p.id=m.part_id WHERE m.id=$1 AND m.approved_at IS NOT NULL AND m.removed_at IS NULL AND p.state='published'",
            [id],
          )
        ).rows[0];
    if (!r) throw new Problem(404, "Media unavailable");
    return new Response(new Uint8Array(r.bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return failure(e);
  }
}
