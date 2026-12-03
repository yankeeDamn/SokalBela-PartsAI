import { pool } from "./db";

type Supplier = {
  supplier_name: string;
  region: string;
  category: string;
  product: string;
  availability: string;
  updated_at: Date;
};

export async function exactSuppliers(part: string, region = "") {
  const ready = await pool().query(
    "SELECT to_regprocedure('public.part_supplier_directory(uuid,text)') IS NOT NULL AS ready",
  );
  if (!ready.rows[0].ready) return null;
  const result = await pool().query<Supplier>(
    "SELECT * FROM public.part_supplier_directory($1,$2)",
    [part, region],
  );
  return result.rows;
}
