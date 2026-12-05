import { createHash } from "node:crypto";
import { z } from "zod";
import { draft, uuid } from "./catalogue";
import {
  optionalColumns,
  requiredColumns,
} from "@/modules/digitisation/import-preflight";
import { audit, memberRole, Problem, type Context } from "./db";
const input = z
  .array(z.record(z.string().max(80), z.string().max(1200)))
  .min(1)
  .max(250);
export async function imports(
  ctx: Context,
  op: string,
  fields: Record<string, unknown>,
) {
  const { db, org, user } = ctx;
  if (!ctx.grants.some((r) => ["admin", "catalogue"].includes(r))) {
    memberRole(ctx, ["owner", "inventory"]);
    if (ctx.kind !== "supplier")
      throw new Problem(403, "Catalogue contributor required");
  }
  if (op === "import") {
    const rows = input.parse(fields.rows);
    const digest = createHash("sha256")
      .update(JSON.stringify(rows))
      .digest("hex");
    const job = (
      await db.query(
        "INSERT INTO import_jobs(org_id,actor,digest) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",
        [org, user, digest],
      )
    ).rows[0];
    if (!job)
      return (
        await db.query(
          "SELECT id FROM import_jobs WHERE org_id=$1 AND digest=$2",
          [org, digest],
        )
      ).rows[0];
    await db.query(
      "INSERT INTO import_rows(job_id,row_no,payload) SELECT $1,ord,value FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS t(value,ord)",
      [job.id, JSON.stringify(rows)],
    );
    await audit(ctx, "import", job.id);
    return job;
  }
  const id = uuid.parse(fields.id);
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))", [id]);
  const job = (
    await db.query("SELECT id FROM import_jobs WHERE id=$1 AND actor=$2", [
      id,
      user,
    ])
  ).rows[0];
  if (!job) throw new Problem(404, "Import unavailable");
  if (op === "retry-import-row") {
    const rowNo = z.coerce.number().int().min(1).max(250).parse(fields.row_no);
    const [payload] = input.parse([
      Object.fromEntries(
        [...requiredColumns, ...optionalColumns].map((key) => [
          key,
          fields[key] ?? "",
        ]),
      ),
    ]);
    if (requiredColumns.some((key) => !payload[key].trim()))
      throw new Problem(400, "Fill all required catalogue fields");
    const corrected = await db.query(
      "UPDATE import_rows SET payload=$3,status='pending',message=NULL WHERE job_id=$1 AND row_no=$2 AND status='error' AND part_id IS NULL RETURNING row_no",
      [id, rowNo, JSON.stringify(payload)],
    );
    if (!corrected.rowCount)
      throw new Problem(409, "Only failed rows can be corrected");
    await audit(ctx, "retry-import-row", id);
    return { id, row_no: rowNo };
  }
  const rows = await db.query(
    "SELECT row_no,payload FROM import_rows WHERE job_id=$1 AND status='pending' ORDER BY row_no LIMIT 20",
    [id],
  );
  for (const item of rows.rows) {
    await db.query("SAVEPOINT import_line");
    try {
      const r = item.payload;
      const master = (
        await db.query(
          "SELECT m.id AS manufacturer,c.id AS category FROM manufacturers m CROSS JOIN categories c WHERE lower(m.name)=lower($1) AND lower(c.name)=lower($2) AND c.archived_at IS NULL AND m.archived_at IS NULL",
          [r.manufacturer, r.category],
        )
      ).rows[0];
      if (!master) throw new Error("Unknown manufacturer or category");
      if (!r.document_reference || !r.source_owner || !r.permission_scope)
        throw new Error("Document, source owner and permission are required");
      if (
        (r.specification_value || r.specification_name || r.unit) &&
        !(
          r.specification_name &&
          r.specification_value &&
          ["mm", "cm", "m", "kg", "g", "bar", "L", "kW"].includes(r.unit)
        )
      )
        throw new Error("Check the specification and measurement unit");
      const duplicate = await db.query(
        "SELECT 1 FROM parts WHERE manufacturer_id=$1 AND normalized_number=$2 AND (state='published' OR owner_org=$3)",
        [
          master.manufacturer,
          normalizePartNumber(r.original_part_number ?? ""),
          org,
        ],
      );
      if (duplicate.rowCount)
        throw new Error("Potential duplicate. Review the existing marking.");
      const part = await draft(ctx, {
        ...master,
        name: r.product_name,
        number: r.original_part_number,
        aliases: r.alias ?? "",
        source: [r.source_owner, r.document_reference, r.page]
          .filter(Boolean)
          .join(" / "),
        permission: r.permission_scope,
        specifications: r.specification_name
          ? { [r.specification_name]: r.specification_value + " " + r.unit }
          : {},
      });
      await db.query(
        "UPDATE import_rows SET status='draft',part_id=$3 WHERE job_id=$1 AND row_no=$2",
        [id, item.row_no, part.id],
      );
    } catch (error) {
      await db.query("ROLLBACK TO SAVEPOINT import_line");
      let message = "Invalid row. Check required fields and references.";
      if (
        error instanceof Error &&
        [
          "Unknown manufacturer or category",
          "Document, source owner and permission are required",
          "Check the specification and measurement unit",
          "Potential duplicate. Review the existing marking.",
        ].includes(error.message)
      )
        message = error.message;
      await db.query(
        "UPDATE import_rows SET status='error',message=$3 WHERE job_id=$1 AND row_no=$2",
        [id, item.row_no, message],
      );
    }
    await db.query("RELEASE SAVEPOINT import_line");
  }
  return { id, processed: rows.rowCount };
}
import { normalizePartNumber } from "@/modules/search/normalize";
