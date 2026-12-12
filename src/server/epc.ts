import sharp from "sharp";
import { z } from "zod";
import {
  epcDraftData,
  epcImport,
  epcItems,
  epcPoint,
  epcRegion,
  type EpcLink,
  type EpcMedia,
} from "@/modules/epc/schema";
import { note, requirePublicPermission, uuid } from "./catalogue";
import { createEpcMasters, epcMasterCandidates } from "./epc-master";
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

async function draftCapability(ctx: Context) {
  const result = await ctx.db.query(
    "SELECT CASE WHEN EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.epc_assemblies'::regclass AND attname='replacement_data' AND NOT attisdropped) THEN has_column_privilege(current_user,'public.epc_assemblies','replacement_data','UPDATE') ELSE false END AS ready",
  );
  return result.rows[0].ready === true;
}

async function replacementDraft(
  ctx: Context,
  fields: Record<string, unknown>,
  finish: boolean,
) {
  if (!(await draftCapability(ctx)))
    throw new Problem(503, "Replacement drafts require migration 015");
  const id = uuid.parse(fields.id);
  const revision = z.string().min(1).max(100).parse(fields.revision);
  const data = epcDraftData.parse(fields);
  if (fields.confirmPrivate !== true || fields.confirmation !== "REPLACE")
    throw new Problem(400, "Confirm authorized private use and REPLACE");
  if (finish && fields.reviewed !== true)
    throw new Problem(400, "Confirm that all marker positions were reviewed");

  const current = await ctx.db.query(
    "SELECT items,replacement_image,updated_at::text AS revision FROM epc_assemblies WHERE id=$1 AND org_id=$2 AND archived_at IS NULL FOR UPDATE",
    [id, ctx.org],
  );
  if (!current.rowCount) throw new Problem(404, "Assembly unavailable");
  const row = current.rows[0];
  if (row.revision !== revision)
    throw new Problem(
      409,
      "Assembly changed. Refresh and resume the saved draft",
    );
  const original = epcItems.parse(row.items);
  const byItem = new Map(data.mappings.map((m) => [m.item, m]));
  if (
    data.mappings.length !== original.length ||
    byItem.size !== original.length ||
    original.some((i) => byItem.get(i.item)?.points.length !== i.points.length)
  )
    throw new Problem(400, "Preserve all component entries and marker counts");

  const items = original.map((i) => {
    const mapping = byItem.get(i.item)!;
    return { ...i, points: mapping.points, region: mapping.region };
  });
  if (finish && items.some((i) => i.points.some((p) => p === null)))
    throw new Problem(
      400,
      "Place every marker before completing the replacement",
    );

  const image =
    fields.image === undefined
      ? (row.replacement_image as Buffer | null)
      : await diagramImage(hdImage.parse(fields.image), true);
  if (!image) throw new Problem(400, "Upload a replacement illustration");
  if (finish) {
    await ctx.db.query(
      "UPDATE epc_assemblies SET image=$3,source=$4,rights=$5,items=$6,replacement_image=NULL,replacement_data=NULL,public_permission=NULL,public_attribution=NULL,published_at=NULL,published_by=NULL,updated_at=now() WHERE id=$1 AND org_id=$2",
      [
        id,
        ctx.org,
        image,
        data.source,
        data.rights,
        JSON.stringify(epcItems.parse(items)),
      ],
    );
  } else {
    await ctx.db.query(
      "UPDATE epc_assemblies SET replacement_image=$3,replacement_data=$4,public_permission=NULL,public_attribution=NULL,published_at=NULL,published_by=NULL,updated_at=now() WHERE id=$1 AND org_id=$2",
      [id, ctx.org, image, JSON.stringify(data)],
    );
  }
  await audit(
    ctx,
    finish ? "epc-complete-replacement" : "epc-save-replacement-draft",
    id,
  );
  const saved = await ctx.db.query(
    "SELECT updated_at::text AS revision FROM epc_assemblies WHERE id=$1 AND org_id=$2",
    [id, ctx.org],
  );
  return { id, draft: !finish, revision: saved.rows[0].revision as string };
}

async function deletionCapability(ctx: Context) {
  const result = await ctx.db.query(
    "SELECT has_table_privilege(current_user,'public.epc_assemblies','DELETE') AND EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='epc_assemblies' AND policyname='epc_delete_archived') AS ready",
  );
  return result.rows[0].ready === true;
}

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
      "save-component-regions",
      "create-master-drafts",
      "archive",
      "restore",
      "publish",
      "unpublish",
      "replace-image",
      "save-replacement-draft",
      "finish-replacement-draft",
      "discard-replacement-draft",
      "delete-archived",
    ])
    .parse(fields.operation);
  if (op === "save-replacement-draft" || op === "finish-replacement-draft") {
    if (!highResolution)
      throw new Problem(400, "Use the assembly image endpoint");
    return replacementDraft(ctx, fields, op === "finish-replacement-draft");
  }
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
  if (op === "create-master-drafts") return createEpcMasters(ctx, fields);
  const id = uuid.parse(fields.id);
  if (op === "save-component-regions") {
    const revision = z.string().min(1).max(100).parse(fields.revision);
    const changes = z
      .array(
        z
          .object({
            item: z.string().min(1).max(30),
            region: epcRegion.nullable(),
          })
          .strict(),
      )
      .min(1)
      .max(250)
      .parse(fields.regions);
    if (fields.reviewed !== true)
      throw new Problem(400, "Confirm reviewed component regions");
    if (!(await draftCapability(ctx)))
      throw new Problem(503, "Component mapping requires migration 015");
    const current = await ctx.db.query(
      "SELECT items,updated_at::text AS revision,published_at,replacement_data IS NOT NULL AS pending FROM epc_assemblies WHERE id=$1 AND org_id=$2 AND archived_at IS NULL FOR UPDATE",
      [id, ctx.org],
    );
    if (!current.rowCount) throw new Problem(404, "Assembly unavailable");
    const row = current.rows[0];
    if (row.revision !== revision || row.pending || row.published_at)
      throw new Problem(
        409,
        "Refresh the private assembly; withdraw any release and resolve replacement drafts first",
      );
    const original = epcItems.parse(row.items);
    const byItem = new Map(
      changes.map((change) => [change.item, change.region]),
    );
    if (
      byItem.size !== changes.length ||
      changes.some(
        (change) => !original.some((item) => item.item === change.item),
      )
    )
      throw new Problem(400, "Use unique existing component references");
    const items = original.map((item) =>
      byItem.has(item.item)
        ? { ...item, region: byItem.get(item.item) ?? undefined }
        : item,
    );
    const saved = await ctx.db.query(
      "UPDATE epc_assemblies SET items=$3,updated_at=now() WHERE id=$1 AND org_id=$2 RETURNING updated_at::text AS revision",
      [id, ctx.org, JSON.stringify(epcItems.parse(items))],
    );
    await audit(ctx, "epc-save-component-regions", id);
    return { id, revision: saved.rows[0].revision as string };
  }
  if (op === "delete-archived") {
    if (!(await deletionCapability(ctx)))
      throw new Problem(503, "Catalogue deletion requires migration 016");
    if (fields.confirmation !== "DELETE")
      throw new Problem(400, "Type DELETE to confirm permanent deletion");
    const revision = z.string().min(1).max(100).parse(fields.revision);
    const current = await ctx.db.query(
      "SELECT archived_at,published_at,updated_at::text AS revision FROM epc_assemblies WHERE id=$1 AND org_id=$2 FOR UPDATE",
      [id, ctx.org],
    );
    if (!current.rowCount) throw new Problem(404, "Assembly unavailable");
    const row = current.rows[0];
    if (!row.archived_at || row.published_at || row.revision !== revision)
      throw new Problem(
        409,
        "Archive the assembly and refresh before deletion",
      );
    const deleted = await ctx.db.query(
      "DELETE FROM epc_assemblies WHERE id=$1 AND org_id=$2 AND archived_at IS NOT NULL AND published_at IS NULL RETURNING id",
      [id, ctx.org],
    );
    if (!deleted.rowCount) throw new Problem(409, "Assembly not deleted");
    await audit(ctx, "epc-delete-archived", id);
    return { id };
  }
  if (op === "discard-replacement-draft") {
    if (!(await draftCapability(ctx)))
      throw new Problem(503, "Replacement drafts require migration 015");
    if (fields.confirmation !== "DISCARD")
      throw new Problem(400, "Type DISCARD to remove the replacement draft");
    const revision = z.string().min(1).max(100).parse(fields.revision);
    const current = await ctx.db.query(
      "SELECT updated_at::text AS revision,replacement_data IS NOT NULL AS pending FROM epc_assemblies WHERE id=$1 AND org_id=$2 AND archived_at IS NULL FOR UPDATE",
      [id, ctx.org],
    );
    if (!current.rowCount) throw new Problem(404, "Assembly unavailable");
    if (current.rows[0].revision !== revision || !current.rows[0].pending)
      throw new Problem(409, "Draft changed. Refresh before discarding");
    await ctx.db.query(
      "UPDATE epc_assemblies SET replacement_image=NULL,replacement_data=NULL,public_permission=NULL,public_attribution=NULL,published_at=NULL,published_by=NULL,updated_at=now() WHERE id=$1 AND org_id=$2",
      [id, ctx.org],
    );
    await audit(ctx, "epc-discard-replacement-draft", id);
    return { id };
  }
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
      "SELECT id,items,updated_at::text AS revision FROM epc_assemblies WHERE id=$1 AND org_id=$2 AND archived_at IS NULL FOR UPDATE",
      [id, ctx.org],
    );
    if (!current.rowCount) throw new Problem(404, "Assembly unavailable");
    if (op === "publish") {
      const releaseMode = z
        .enum(["eligible", "complete"])
        .default("eligible")
        .parse(fields.releaseMode);
      if (
        fields.revision !== undefined &&
        fields.revision !== current.rows[0].revision
      )
        throw new Problem(409, "Assembly changed. Refresh publication review.");
      if (await draftCapability(ctx)) {
        const pending = await ctx.db.query(
          "SELECT replacement_data IS NOT NULL AS pending FROM epc_assemblies WHERE id=$1 AND org_id=$2",
          [id, ctx.org],
        );
        if (pending.rows[0]?.pending)
          throw new Problem(
            409,
            "Complete the private replacement mapping before release",
          );
      }
      if (fields.confirmation !== "PUBLISH")
        throw new Problem(400, "Confirm reviewed mappings and display rights");
      const permission = requirePublicPermission(fields.permission);
      const attribution = note.parse(fields.attribution);
      await ctx.db.query(
        "UPDATE epc_assemblies SET public_permission=$2,public_attribution=$3,published_at=now(),published_by=$4,updated_at=now() WHERE id=$1",
        [id, permission, attribution, ctx.user],
      );
      const eligible = await ctx.db.query(
        "SELECT id,jsonb_array_length(items) AS eligible FROM epc_customer_assembly($1)",
        [id],
      );
      if (!eligible.rowCount)
        throw new Problem(
          409,
          "At least one eligible published part is required",
        );
      if (
        releaseMode === "complete" &&
        Number(eligible.rows[0].eligible) !==
          epcItems.parse(current.rows[0].items).length
      )
        throw new Problem(409, "Some components are not eligible for release");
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
          "SELECT id,title,manufacturer_id,source,rights,image,encode(sha256(image),'hex') AS image_sha256,items,updated_at::text AS revision,archived_at IS NOT NULL AS archived,published_at IS NOT NULL AS published FROM epc_assemblies WHERE id=$1 AND org_id=$2",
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
  const draftReady = await draftCapability(ctx);
  const deletionReady = await deletionCapability(ctx);
  const draftRow = draftReady
    ? (
        await ctx.db.query(
          "SELECT replacement_image,replacement_data FROM epc_assemblies WHERE id=$1 AND org_id=$2",
          [id.data, ctx.org],
        )
      ).rows[0]
    : undefined;
  const draft = draftRow?.replacement_data
    ? {
        ...epcDraftData.parse(draftRow.replacement_data),
        image:
          "data:image/webp;base64," +
          Buffer.from(draftRow.replacement_image).toString("base64"),
      }
    : null;
  const items = epcItems.parse(selected.items);
  const numbers = items.map((i) => i.number.toLowerCase()).filter(Boolean);
  const matches = (
    await ctx.db.query<
      EpcLink & {
        permission: string | null;
        reviewer: string | null;
        contributor: string;
      }
    >(
      "SELECT p.id,p.name,p.original_number,p.state,p.specifications,p.source,p.permission,photo_reviewer(p) AS reviewer,p.contributor,c.name AS category FROM parts p JOIN categories c ON c.id=p.category_id WHERE p.owner_org=$1 AND p.manufacturer_id=$2 AND lower(p.original_number)=ANY($3::text[])",
      [ctx.org, selected.manufacturer_id, numbers],
    )
  ).rows;
  const byNumber = new Map<string, typeof matches>();
  for (const match of matches) {
    const number = match.original_number.toLowerCase();
    const group = byNumber.get(number);
    if (group) group.push(match);
    else byNumber.set(number, [match]);
  }
  const media = (
    await ctx.db.query<EpcMedia & { part_id: string }>(
      "SELECT id,part_id,view_type,attribution,licence,illustrative,approved_at IS NOT NULL AS approved,(platform_access('admin') AND contributor=actor_id() AND approved_at IS NULL AND reviewer IS NULL AND NOT EXISTS(SELECT 1 FROM photo_changes c WHERE c.replacement=part_media.id)) AS editable_draft,removed_at IS NOT NULL AS removed,is_primary,quality_warning,(SELECT operation FROM photo_changes c WHERE c.media_id=part_media.id AND c.decision IS NULL) AS pending_change FROM part_media WHERE owner_org=$1 AND part_id=ANY($2::uuid[]) ORDER BY part_id,removed_at IS NOT NULL,is_primary DESC,approved_at IS NULL,illustrative,approved_at DESC NULLS LAST,created_at DESC,id",
      [ctx.org, matches.map((part) => part.id)],
    )
  ).rows;
  const categories = (
    await ctx.db.query<{ id: string; name: string }>(
      "SELECT id,name FROM categories WHERE archived_at IS NULL ORDER BY name",
    )
  ).rows;
  const reviewers = ctx.grants.includes("admin")
    ? (
        await ctx.db.query<{ id: string; name: string }>(
          "SELECT DISTINCT u.id,coalesce(u.name,u.id) AS name FROM platform_roles r JOIN users u ON u.id=r.user_id WHERE r.role IN ('admin','verifier') AND NOT u.suspended AND u.id<>$1 ORDER BY name",
          [ctx.user],
        )
      ).rows
    : [];
  const photoRole = [
    "owner",
    "inventory",
    "annotator",
    "manufacturer_rep",
    "org_admin",
  ].includes(ctx.role);
  const namesByNumber = new Map<string, Set<string>>();
  for (const item of items) {
    const number = item.number.toLowerCase();
    const names = namesByNumber.get(number) ?? new Set<string>();
    names.add(item.name.toLowerCase());
    namesByNumber.set(number, names);
  }
  const links = items.map((i) => {
    const candidates = byNumber.get(i.number.toLowerCase()) ?? [];
    return {
      item: i.item,
      part: candidates.length === 1 ? candidates[0] : null,
      ambiguous: candidates.length > 1,
      identityConflict:
        Boolean(i.number) &&
        (namesByNumber.get(i.number.toLowerCase())?.size ?? 0) > 1,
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
      imageSha256: String(selected.image_sha256),
      manufacturerId: String(selected.manufacturer_id),
      categories,
      masterCandidates: await epcMasterCandidates(
        ctx,
        String(selected.manufacturer_id),
        items,
      ),
      replacementReady,
      draftReady,
      deletionReady,
      draft,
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
        media: part ? media.filter((m) => m.part_id === part.id) : [],
        photoReviewers:
          part &&
          part.state === "published" &&
          !part.reviewer &&
          ctx.grants.includes("admin")
            ? reviewers.filter((r) => r.id !== part.contributor)
            : null,
        canUpload: Boolean(
          photoRole &&
          part &&
          ((["draft", "needs_correction"].includes(part.state) &&
            (part.contributor === ctx.user || ctx.grants.includes("admin"))) ||
            (["verified", "published"].includes(part.state) &&
              (part.reviewer
                ? part.reviewer !== part.contributor &&
                  part.reviewer !== ctx.user
                : ctx.grants.includes("admin")))),
        ),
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
