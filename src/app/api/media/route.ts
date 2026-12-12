import {
  managePhotoDraft,
  lockPhotos,
  requestPhoto,
} from "@/server/photo-changes";
import { photoWarning } from "@/modules/epc/photo-quality";
import sharp from "sharp";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import {
  asMember,
  audit,
  memberRole,
  Problem,
  type Context,
} from "@/server/db";
import { failure, json, throttle } from "@/server/http";
export async function POST(req: Request) {
  try {
    const u = await requireUser();
    if (
      req.headers.get("origin") !==
      new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").origin
    )
      throw new Problem(403, "Origin mismatch");
    await throttle("media:" + u.id, 15);
    const org = z.uuid().parse(req.headers.get("x-organization"));
    const part = z.uuid().parse(req.headers.get("x-part"));
    const replaces = req.headers.get("x-replace");
    const draft = req.headers.get("x-replace-draft");
    if (draft && replaces)
      throw new Problem(400, "Select only one photo to replace");
    const view = z
      .enum(["front", "rear", "side", "dimensions", "exploded", "illustration"])
      .parse(req.headers.get("x-view"));
    const attribution = z
      .string()
      .trim()
      .min(1)
      .max(300)
      .parse(decodeURIComponent(req.headers.get("x-source") ?? ""));
    const licence = z
      .string()
      .trim()
      .min(1)
      .max(300)
      .parse(decodeURIComponent(req.headers.get("x-rights") ?? ""));
    async function checkPart(ctx: Context, lock: boolean) {
      memberRole(ctx, [
        "owner",
        "inventory",
        "annotator",
        "manufacturer_rep",
        "org_admin",
      ]);
      const p = await ctx.db.query(
        "SELECT id FROM parts p WHERE id=$1 AND owner_org=$2 AND (state IN ('draft','needs_correction') OR (state IN ('verified','published') AND ((photo_reviewer(p) IS NULL AND platform_access('admin')) OR (photo_reviewer(p)<>contributor AND photo_reviewer(p)<>$3))))" +
          (lock ? " FOR UPDATE" : ""),
        [part, org, u.id],
      );
      if (!p.rowCount)
        throw new Problem(
          404,
          "This part is unavailable for photo uploads in your workspace.",
        );
      if (lock) await lockPhotos(ctx, part);
      const quota = await ctx.db.query(
        "SELECT count(*) FROM part_media WHERE part_id=$1 AND removed_at IS NULL",
        [part],
      );
      if (Number(quota.rows[0].count) >= (replaces || draft ? 13 : 12))
        throw new Problem(409, "Twelve images per part allowed");
    }
    await asMember(u.id, org, (ctx) => checkPart(ctx, false));
    const reader = req.body?.getReader();
    if (!reader) throw new Problem(400, "Missing image");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 5_000_000) {
        await reader.cancel();
        throw new Problem(413, "Image exceeds 5 MB");
      }
      chunks.push(value);
    }
    const input = Buffer.concat(chunks);
    const source = sharp(input, { limitInputPixels: 16000000 });
    const meta = await source.metadata().catch(() => ({ format: "invalid" }));
    if (!["jpeg", "png", "webp"].includes(meta.format ?? ""))
      throw new Problem(415, "Upload JPEG, PNG or WebP");
    if (("pages" in meta ? (meta.pages ?? 1) : 1) > 1)
      throw new Problem(415, "Upload a single static image");
    const img = await source
      .rotate()
      .resize({
        width: 3072,
        height: 3072,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 92 })
      .toBuffer();
    if (img.length > 3000000)
      throw new Problem(
        413,
        "Optimized image exceeds 3 MB. Export a smaller image.",
      );
    const sample = await sharp(img)
      .resize(192, 192, { fit: "inside" })
      .removeAlpha()
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const warning = photoWarning(
      "width" in meta ? meta.width : 0,
      "height" in meta ? meta.height : 0,
      sample.data,
      sample.info.width,
    );
    const thumb = await sharp(img)
      .resize(300, 240, { fit: "inside" })
      .webp()
      .toBuffer();
    return json(
      await asMember(u.id, org, async (ctx) => {
        await checkPart(ctx, true);
        const r = await ctx.db.query(
          "INSERT INTO part_media(part_id,owner_org,contributor,view_type,attribution,licence,illustrative,dataset_rights,image,thumbnail,quality_warning) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id",
          [
            part,
            org,
            u.id,
            view,
            attribution,
            licence,
            view === "illustration",
            req.headers.get("x-dataset-rights") === "yes",
            img,
            thumb,
            warning || null,
          ],
        );
        if (draft)
          await managePhotoDraft(ctx, { id: draft, part }, r.rows[0].id);
        if (replaces)
          await requestPhoto(
            ctx,
            { id: replaces, reason: "Replace with new photograph" },
            { id: r.rows[0].id, part },
          );
        await audit(ctx, "add-media", r.rows[0].id);
        return r.rows[0];
      }),
      201,
    );
  } catch (e) {
    return failure(e);
  }
}
