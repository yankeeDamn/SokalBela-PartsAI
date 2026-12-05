import { z } from "zod";
import { audit, platform, Problem, type Context } from "./db";
import { short, uuid } from "./catalogue";

const change = z.object({
  operation: z.enum(["create", "edit", "archive", "restore", "delete"]),
  id: uuid.optional(),
  name: short.optional(),
  group: short.optional(),
  description: z.string().trim().max(500).default(""),
  confirmation: z.string().optional(),
});

export async function categoryManagement(
  ctx: Context,
  fields: Record<string, unknown>,
) {
  platform(ctx, "admin");
  const f = change.parse(fields);
  if (f.operation !== "create" && !f.id)
    throw new Problem(400, "Choose a category");
  if (["create", "edit"].includes(f.operation) && (!f.name || !f.group))
    throw new Problem(400, "Enter a category name and group");
  if (f.operation === "delete" && f.confirmation !== "DELETE")
    throw new Problem(400, "Type DELETE to confirm permanent removal");
  try {
    const result = await ctx.db.query(
      "SELECT admin_category_change($1,$2,$3,$4,$5) AS id",
      [
        f.operation,
        f.id ?? null,
        f.name ?? null,
        f.group ?? null,
        f.description,
      ],
    );
    const id = result.rows[0].id;
    await audit(ctx, "category-" + f.operation, id);
    return { id };
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "P0001"
    )
      throw new Problem(409, error.message);
    throw error;
  }
}

export async function categoryInventory(ctx: Context) {
  platform(ctx, "admin");
  const result = await ctx.db.query<{
    id: string;
    name: string;
    group_name: string;
    description: string;
    archived: boolean;
    parts: number;
    published: number;
    attributes: number;
  }>(`SELECT c.id,c.name,c.group_name,c.description,c.archived_at IS NOT NULL AS archived,
    (SELECT count(*)::int FROM parts p WHERE p.category_id=c.id) AS parts,
    (SELECT count(*)::int FROM parts p WHERE p.category_id=c.id AND p.state='published') AS published,
    (SELECT count(*)::int FROM category_attributes a WHERE a.category_id=c.id) AS attributes
    FROM categories c ORDER BY c.group_name,c.name`);
  return result.rows;
}
