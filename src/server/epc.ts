import sharp from "sharp";
import { z } from "zod";
import {
  epcImport,
  epcItems,
  epcPoint,
  epcRegion,
  type EpcLink,
} from "@/modules/epc/schema";
import { note, requirePublicPermission, uuid } from "./catalogue";
import { audit, platform, Problem, type Context } from "./db";

async function diagramImage(encoded: string, highResolution = false) {
  let image: Buffer;
  try {
    const input = Buffer.from(encoded, "base64");
    if (input.length > (highResolution ? 5000000 : 360000))
      throw new Problem(413, "Image exceeds the upload limit");
    const source = sharp(input, {
      limitInputPixels: highResolution ? 16777216 : 16000000,
    });
    const meta = await source.metadata();
    if (!["png", "jpeg", "webp"].includes(meta.format ?? ""))
      throw new Error("Unsupported format");
    if (meta.orientation && meta.orientation !== 1)
      throw new Error("Normalize image orientation before importing");
    if (
      highResolution &&
      ((meta.width ?? 0) > 4096 || (meta.height ?? 0) > 4096)
    )
      throw new Problem(
        400,
        "Export the diagram at up to 4096 pixels per side",
      );
    if ((meta.pages ?? 1) > 1)
      throw new Problem(400, "Use a single static illustration");
    image = await source.webp({ quality: highResolution ? 94 : 90 }).toBuffer();
    if (highResolution && image.length > 3000000)
      image = await source.webp({ quality: 90 }).toBuffer();
    if (highResolution && image.length > 3000000)
      image = await source.webp({ quality: 86 }).toBuffer();
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(400, "Use an upright PNG, JPEG or WebP diagram");
  }
  if (image.length > 3000000)
    throw new Problem(
      413,
      "Optimized image exceeds 3 MB. Export a simpler or slightly smaller illustration.",
    );
  return image;
}

const replacement = epcImport
  .pick({ source: true, rights: true, image: true })
  .extend({
    revision: z.string().min(1).max(100),
    mappings: z
      .array(
        z.object({
          item: z.string().min(1).max(30),
          points: z.array(epcPoint).min(1).max(10),
          region: epcRegion.optional(),
        }),
      )
      .min(1)
      .max(250),
  });

const hdImage = z
  .string()
  .min(1)
  .max(6666668)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/);

export async function epcAction(
  ctx: Context,
  fields: Record<string, unknown>,
  highResolution = false,
) {
  platform(ctx, "admin");
  const op = z
    .enum([
      "import",
      "edit",
      "archive",
      "restore",
      "publish",
      "unpublish",
      "replace-image",
    ])
    .parse(fields.operation);
  if (op === "import") {
    const manufacturer = uuid.parse(fields.manufacturer);
    const input = (
      highResolution ? epcImport.extend({ image: hdImage }) : epcImport
    ).parse(fields);
    if (fields.confirmPrivate !== true)
      throw new Problem(400, "Confirm authorized private evaluation");
    const active = await ctx.db.query(
      "SELECT id FROM manufacturers WHERE id=$1 AND archived_at IS NULL",
      [manufacturer],
    );
    if (!active.rowCount)
      throw new Problem(400, "Choose an active manufacturer");
    await ctx.db.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1,19))",
      [ctx.org],
    );
    const count = await ctx.db.query(
      "SELECT count(*)::int AS n FROM epc_assemblies WHERE org_id=$1",
      [ctx.org],
    );
    if (count.rows[0].n >= 20)
      throw new Problem(
        409,
        "Pilot limit is 20 assembly diagrams per workspace",
      );
    const image = await diagramImage(input.image, highResolution);
    const r = await ctx.db.query(
      "INSERT INTO epc_assemblies(org_id,manufacturer_id,contributor,title,source,rights,image,items) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
      [
        ctx.org,
        manufacturer,
        ctx.user,
        input.title,
        input.source,
        input.rights,
        image,
        JSON.stringify(input.items),
      ],
    );
    await audit(ctx, "epc-import-private", r.rows[0].id);
    return r.rows[0];
  }
  const id = uuid.parse(fields.id);
  if (op === "replace-image") {
    const capability = await ctx.db.query(
      "SELECT has_column_privilege(current_user,'public.epc_assemblies','image','UPDATE') AND has_column_privilege(current_user,'public.epc_assemblies','source','UPDATE') AND has_column_privilege(current_user,'public.epc_assemblies','rights','UPDATE') AS ready",
    );
    if (!capability.rows[0].ready)
      throw new Problem(503, "Image replacement migration is not installed");
    const input = (
      highResolution ? replacement.extend({ image: hdImage }) : replacement
    ).parse(fields);
    if (fields.confirmPrivate !== true || fields.confirmation !== "REPLACE")
      throw new Problem(400, "Confirm rights and reviewed marker positions");
    const current = await ctx.db.query(
      "SELECT items,updated_at::text AS revision FROM epc_assemblies WHERE id=$1 AND org_id=$2 AND archived_at IS NULL FOR UPDATE",
      [id, ctx.org],
    );
    if (!current.rowCount) throw new Problem(404, "Assembly unavailable");
    if (current.rows[0].revision !== input.revision)
      throw new Problem(409, "Assembly changed. Refresh and review again");
    const original = epcItems.parse(current.rows[0].items);
    const mappings = new Map(input.mappings.map((m) => [m.item, m]));
    if (
      mappings.size !== original.length ||
      input.mappings.length !== original.length
    )
      throw new Problem(400, "Remap every existing component exactly once");
    const items = original.map((item) => {
      const mapping = mappings.get(item.item);
      if (!mapping || mapping.points.length !== item.points.length)
        throw new Problem(400, "Remap every existing marker");
      return { ...item, points: mapping.points, region: mapping.region };
    });
    const image = await diagramImage(input.image, highResolution);
    await ctx.db.query(
      "UPDATE epc_assemblies SET image=$3,source=$4,rights=$5,items=$6,public_permission=NULL,public_attribution=NULL,published_at=NULL,published_by=NULL,updated_at=now() WHERE id=$1 AND org_id=$2",
      [id, ctx.org, image, input.source, input.rights, JSON.stringify(items)],
    );
    await audit(ctx, "epc-replace-image-private", id);
    return { id };
  }
  if (op === "publish" || op === "unpublish") {
    const current = await ctx.db.query(
      "SELECT id FROM epc_assemblies WHERE id=$1 AND org_id=$2 AND archived_at IS NULL FOR UPDATE",
      [id, ctx.org],
    );
    if (!current.rowCount) throw new Problem(404, "Assembly unavailable");
    if (op === "publish") {
      if (fields.confirmation !== "PUBLISH")
        throw new Problem(400, "Confirm reviewed mappings and display rights");
      const permission = requirePublicPermission(
        String(fields.permission ?? ""),
      );
      const attribution = note.parse(fields.attribution);
      await ctx.db.query(
        "UPDATE epc_assemblies SET public_permission=$2,public_attribution=$3,published_at=now(),published_by=$4,updated_at=now() WHERE id=$1",
        [id, permission, attribution, ctx.user],
      );
      const eligible = await ctx.db.query(
        "SELECT id FROM epc_customer_assembly($1)",
        [id],
      );
      if (!eligible.rowCount)
        throw new Problem(
          409,
          "At least one eligible published part is required",
        );
    } else {
      await ctx.db.query(
        "UPDATE epc_assemblies SET public_permission=NULL,public_attribution=NULL,published_at=NULL,published_by=NULL,updated_at=now() WHERE id=$1",
        [id],
      );
    }
    await audit(ctx, "epc-" + op, id);
    return { id };
  }
  const r =
    op === "edit"
      ? await ctx.db.query(
          "UPDATE epc_assemblies SET items=$3,updated_at=now() WHERE id=$1 AND org_id=$2 AND archived_at IS NULL RETURNING id",
          [id, ctx.org, JSON.stringify(epcItems.parse(fields.items))],
        )
      : await ctx.db.query(
          "UPDATE epc_assemblies SET archived_at=CASE WHEN $3 THEN now() ELSE NULL END,updated_at=now() WHERE id=$1 AND org_id=$2 RETURNING id",
          [id, ctx.org, op === "archive"],
        );
  if (!r.rowCount) throw new Problem(404, "Assembly unavailable");
  await audit(ctx, "epc-" + op, id);
  return r.rows[0];
}

export async function epcData(ctx: Context, requested?: string) {
  platform(ctx, "admin");
  const manufacturers = (
    await ctx.db.query<{ id: string; name: string }>(
      "SELECT id,name FROM manufacturers WHERE archived_at IS NULL ORDER BY name",
    )
  ).rows;
  const assemblies = (
    await ctx.db.query<{
      id: string;
      title: string;
      manufacturer: string;
      archived: boolean;
      published: boolean;
    }>(
      "SELECT a.id,a.title,m.name AS manufacturer,a.archived_at IS NOT NULL AS archived,a.published_at IS NOT NULL AS published FROM epc_assemblies a JOIN manufacturers m ON m.id=a.manufacturer_id WHERE a.org_id=$1 ORDER BY a.created_at DESC LIMIT 20",
      [ctx.org],
    )
  ).rows;
  const id = z.uuid().safeParse(requested);
  const selected = id.success
    ? (
        await ctx.db.query(
          "SELECT id,title,manufacturer_id,source,rights,image,items,updated_at::text AS revision,archived_at IS NOT NULL AS archived,published_at IS NOT NULL AS published FROM epc_assemblies WHERE id=$1 AND org_id=$2",
          [id.data, ctx.org],
        )
      ).rows[0]
    : undefined;
  if (!selected) return { manufacturers, assemblies, selected: null };
  const replacementReady =
    (
      await ctx.db.query(
        "SELECT has_column_privilege(current_user,'public.epc_assemblies','image','UPDATE') AND has_column_privilege(current_user,'public.epc_assemblies','source','UPDATE') AND has_column_privilege(current_user,'public.epc_assemblies','rights','UPDATE') AS ready",
      )
    ).rows[0].ready === true;
  const items = epcItems.parse(selected.items);
  const numbers = items.map((i) => i.number.toLowerCase()).filter(Boolean);
  const matches = (
    await ctx.db.query<EpcLink & { permission: string | null }>(
      "SELECT p.id,p.name,p.original_number,p.state,p.specifications,p.source,p.permission,c.name AS category FROM parts p JOIN categories c ON c.id=p.category_id WHERE p.owner_org=$1 AND p.manufacturer_id=$2 AND lower(p.original_number)=ANY($3::text[])",
      [ctx.org, selected.manufacturer_id, numbers],
    )
  ).rows;
  const links = items.map((i) => {
    const candidates = matches.filter(
      (p) => p.original_number.toLowerCase() === i.number.toLowerCase(),
    );
    return {
      item: i.item,
      part: candidates.length === 1 ? candidates[0] : null,
      ambiguous: candidates.length > 1,
    };
  });
  const readiness = links.map((link) => {
    let reason = "Eligible";
    if (link.ambiguous) reason = "Ambiguous part mapping";
    else if (!link.part) reason = "No exact master part";
    else if (link.part.state !== "published") reason = "Part not published";
    else {
      try {
        requirePublicPermission(link.part.permission ?? "");
      } catch {
        reason = "Public permission reference required";
      }
    }
    return { item: link.item, reason };
  });
  return {
    manufacturers,
    assemblies,
    selected: {
      readiness,
      id: String(selected.id),
      title: String(selected.title),
      revision: String(selected.revision),
      replacementReady,
      source: String(selected.source),
      rights: String(selected.rights),
      archived: Boolean(selected.archived),
      published: Boolean(selected.published),
      image:
        "data:image/webp;base64," +
        Buffer.from(selected.image).toString("base64"),
      items,
      links: links.map(({ part, ...link }) => ({
        ...link,
        part: part
          ? {
              id: part.id,
              name: part.name,
              original_number: part.original_number,
              state: part.state,
              specifications: part.specifications,
              source: part.source,
              category: part.category,
            }
          : null,
      })),
    },
  };
}
