import { z } from "zod";
import { audit, platform, Problem, type Context } from "./db";
import { short, uuid } from "./catalogue";

const change = z.object({
  entity: z.enum(["manufacturer", "brand", "vehicle"]),
  operation: z.enum(["create", "edit", "archive", "restore"]),
  id: uuid.optional(),
  name: short.optional(),
  manufacturer: uuid.optional(),
});

export async function manufacturerManagement(
  ctx: Context,
  fields: Record<string, unknown>,
) {
  platform(ctx, "admin");
  const f = change.parse(fields);
  if (f.operation !== "create" && !f.id)
    throw new Problem(400, "Choose a master record");
  if (["create", "edit"].includes(f.operation)) {
    if (!f.name) throw new Problem(400, "Enter a name");
    if (f.entity !== "manufacturer" && !f.manufacturer)
      throw new Problem(400, "Choose a manufacturer");
  }
  try {
    const result = await ctx.db.query(
      "SELECT admin_manufacturer_change($1,$2,$3,$4,$5) AS id",
      [
        f.entity,
        f.operation,
        f.id ?? null,
        f.name ?? null,
        f.manufacturer ?? null,
      ],
    );
    const id = result.rows[0].id;
    await audit(ctx, f.entity + "-" + f.operation, id);
    return { id };
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P0001")
      throw new Problem(409, error.message);
    throw error;
  }
}

export type Manufacturer = {
  id: string;
  name: string;
  archived: boolean;
  parts: number;
  published: number;
  brands: number;
  models: number;
};

export type Brand = {
  id: string;
  name: string;
  manufacturer_id: string | null;
  archived: boolean;
};

export type VehicleModel = {
  id: string;
  name: string;
  manufacturer_id: string;
  archived: boolean;
  variants: number;
  claims: number;
};

export type VehicleVariant = {
  id: string;
  name: string;
  model_id: string;
  market: string;
};

export async function manufacturerInventory(ctx: Context) {
  platform(ctx, "admin");
  const manufacturers = await ctx.db.query<Manufacturer>(
    `SELECT m.id,m.name,m.archived_at IS NOT NULL AS archived,
      (SELECT count(*)::int FROM parts p WHERE p.manufacturer_id=m.id) AS parts,
      (SELECT count(*)::int FROM parts p WHERE p.manufacturer_id=m.id AND p.state='published') AS published,
      (SELECT count(*)::int FROM brands b WHERE b.manufacturer_id=m.id) AS brands,
      (SELECT count(*)::int FROM vehicle_models v WHERE v.manufacturer_id=m.id) AS models
      FROM manufacturers m ORDER BY m.name,m.id`,
  );
  const brands = await ctx.db.query<Brand>(
    "SELECT id,name,manufacturer_id,archived_at IS NOT NULL AS archived FROM brands ORDER BY name,id",
  );
  const models = await ctx.db.query<VehicleModel>(
    `SELECT m.id,m.name,m.manufacturer_id,m.archived_at IS NOT NULL AS archived,
      (SELECT count(*)::int FROM vehicle_variants v WHERE v.model_id=m.id) AS variants,
      (SELECT count(*)::int FROM part_claims c WHERE c.vehicle_model=m.id) AS claims
      FROM vehicle_models m ORDER BY m.name,m.id`,
  );
  const variants = await ctx.db.query<VehicleVariant>(
    "SELECT id,name,model_id,market FROM vehicle_variants ORDER BY name,id",
  );
  return {
    manufacturers: manufacturers.rows,
    brands: brands.rows,
    models: models.rows,
    variants: variants.rows,
  };
}
