import { z } from "zod";
import { requireUser } from "@/server/auth";
import { asMember, platform, Problem, audit } from "@/server/db";
import { failure, throttle } from "@/server/http";
export async function GET(req: Request) {
  try {
    const u = await requireUser(),
      p = new URL(req.url).searchParams;
    await throttle("export:" + u.id, 12);
    return await asMember(u.id, z.uuid().parse(p.get("org")), async (ctx) => {
      platform(ctx, "catalogue");
      const id = z.uuid().parse(p.get("id"));
      const ds = (
        await ctx.db.query(
          "SELECT name,version,guidelines FROM datasets WHERE id=$1",
          [id],
        )
      ).rows[0];
      if (!ds) throw new Problem(404, "Dataset unavailable");
      const result = await ctx.db.query(
        "SELECT t.task_type,t.label,t.geometry,m.id AS image_id,m.attribution,m.licence FROM dataset_items i JOIN annotation_tasks t ON t.id=i.task_id JOIN part_media m ON m.id=t.media_id JOIN parts p ON p.id=m.part_id WHERE dataset_id=$1 AND p.state='published' AND m.approved_at IS NOT NULL AND m.removed_at IS NULL AND m.dataset_rights AND t.state='approved' ORDER BY t.id",
        [id],
      );
      const total = (
        await ctx.db.query(
          "SELECT count(*) AS n FROM dataset_items WHERE dataset_id=$1",
          [id],
        )
      ).rows[0].n;
      if (Number(total) !== result.rowCount)
        throw new Problem(
          409,
          "A source was withdrawn. Review this dataset version.",
        );
      await audit(ctx, "dataset-export", id);
      return new Response(JSON.stringify({ ...ds, items: result.rows }), {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": "attachment; filename=dataset.json",
          "Cache-Control": "no-store",
        },
      });
    });
  } catch (e) {
    return failure(e);
  }
}
