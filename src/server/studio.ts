import { z } from "zod";
import { platform, audit, Problem, type Context } from "./db";
import { short, note, uuid } from "./catalogue";
import { bounds } from "./geometry";
export async function studio(ctx: Context, f: Record<string, unknown>) {
  const { db, user } = ctx;
  let row;
  switch (f.op) {
    case "assign": {
      platform(ctx, "catalogue");
      const v = z
        .object({
          media: uuid,
          assignee: short,
          type: z.enum([
            "classification",
            "bounding_box",
            "transcription",
            "attribute",
            "quality",
            "document_class",
          ]),
        })
        .parse(f);
      row = (
        await db.query(
          "INSERT INTO annotation_tasks(media_id,assigned_to,created_by,task_type) SELECT m.id,$2,$3,$4 FROM part_media m JOIN parts p ON p.id=m.part_id WHERE m.id=$1 AND m.dataset_rights AND m.approved_at IS NOT NULL AND m.removed_at IS NULL AND p.state='published' AND EXISTS(SELECT 1 FROM organization_memberships a WHERE a.user_id=$2 AND a.role='annotator') RETURNING id",
          [v.media, v.assignee, user, v.type],
        )
      ).rows[0];
      break;
    }
    case "annotate": {
      const id = uuid.parse(f.id);
      const t = (
        await db.query(
          "SELECT task_type FROM annotation_tasks WHERE id=$1 AND assigned_to=$2 AND state IN ('assigned','correction') FOR UPDATE",
          [id, user],
        )
      ).rows[0];
      if (!t) throw new Problem(404, "Assigned task unavailable");
      const box = t.task_type === "bounding_box" ? bounds.parse(f) : null;
      row = (
        await db.query(
          "UPDATE annotation_tasks SET label=$1,geometry=$2,state='submitted' WHERE id=$3 RETURNING id",
          [short.parse(f.label), box, id],
        )
      ).rows[0];
      break;
    }
    case "decide": {
      platform(ctx, "catalogue");
      const v = z
        .object({
          id: uuid,
          decision: z.enum(["approved", "correction", "rejected"]),
          feedback: note,
        })
        .parse(f);
      row = (
        await db.query(
          "UPDATE annotation_tasks SET state=$1,feedback=$2,reviewer=$3 WHERE id=$4 AND state='submitted' AND assigned_to<>$3 RETURNING id",
          [v.decision, v.feedback, user, v.id],
        )
      ).rows[0];
      break;
    }
    case "dataset": {
      platform(ctx, "catalogue");
      const v = z
        .object({
          name: short,
          version: z.coerce.number().int().positive(),
          guidelines: note,
          tasks: z
            .string()
            .max(5000)
            .transform((s) =>
              Array.from(
                new Set(s.split(",").map((x) => uuid.parse(x.trim()))),
              ),
            ),
        })
        .parse(f);
      row = (
        await db.query(
          "INSERT INTO datasets(name,version,guidelines,created_by) VALUES($1,$2,$3,$4) RETURNING id",
          [v.name, v.version, v.guidelines, user],
        )
      ).rows[0];
      const r = await db.query(
        "INSERT INTO dataset_items(dataset_id,task_id) SELECT $1,t.id FROM annotation_tasks t JOIN part_media m ON m.id=t.media_id JOIN parts p ON p.id=m.part_id WHERE t.id=ANY($2::uuid[]) AND t.state='approved' AND m.approved_at IS NOT NULL AND m.removed_at IS NULL AND m.dataset_rights AND p.state='published'",
        [row.id, v.tasks],
      );
      if (r.rowCount !== v.tasks.length)
        throw new Problem(
          409,
          "Each item needs a reviewed annotation and redistribution rights",
        );
      break;
    }
    default:
      throw new Problem(400, "Unknown studio operation");
  }
  if (!row) throw new Problem(409, "Task unavailable for this action");
  await audit(ctx, String(f.op), row.id);
  return row;
}
