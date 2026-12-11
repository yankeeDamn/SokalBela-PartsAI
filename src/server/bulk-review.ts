import { z } from "zod";
import { note, review, uuid } from "./catalogue";
import { platform, Problem, type Context } from "./db";

export async function bulkReview(
  ctx: Context,
  fields: Record<string, unknown>,
) {
  const input = z
    .object({
      step: z.enum(["submitted", "under_review", "verified", "published"]),
      entries: z
        .array(z.object({ id: uuid, evidence: note.optional() }).strict())
        .min(1)
        .max(50),
      reviewer: z.string().trim().min(1).max(160).optional(),
      confirmed: z.literal(true),
    })
    .strict()
    .parse(fields);
  const ids = input.entries.map((entry) => entry.id).sort();
  if (new Set(ids).size !== ids.length)
    throw new Problem(400, "Select each master record only once");
  if (input.step === "under_review" || input.step === "published")
    platform(ctx, "catalogue");
  if (input.step === "verified") platform(ctx, "verifier");
  if (input.step === "under_review" && !input.reviewer)
    throw new Problem(400, "Choose an independent reviewer");
  if (
    input.step === "verified" &&
    input.entries.some((entry) => !entry.evidence)
  )
    throw new Problem(400, "Record evidence for every selected identity");
  const rows = await ctx.db.query(
    "SELECT id,owner_org,contributor,reviewer,state FROM parts WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
    [ids],
  );
  if (
    rows.rowCount !== ids.length ||
    rows.rows.some((part) =>
      input.step === "verified"
        ? part.reviewer !== ctx.user || part.contributor === ctx.user
        : part.owner_org !== ctx.org,
    )
  )
    throw new Problem(
      403,
      "Batch contains an unavailable or unauthorized part",
    );
  if (
    input.step === "published" &&
    rows.rows.some(
      (part) => !part.reviewer || part.reviewer === part.contributor,
    )
  )
    throw new Problem(
      409,
      "Independent identity review required for every part",
    );
  const byId = new Map(input.entries.map((entry) => [entry.id, entry]));
  // The existing review operation owns the transition rules, permission checks,
  // reviewer assignment, evidence and audit. Any failure rolls back the batch.
  for (const id of ids) {
    const entry = byId.get(id)!;
    await review(ctx, id, input.step, entry.evidence ?? "", input.reviewer);
  }
  return { count: ids.length, state: input.step };
}
