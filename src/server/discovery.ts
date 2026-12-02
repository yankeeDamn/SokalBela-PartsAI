import { pool } from "./db";
import { uuid } from "./catalogue";
type Detail = {
  id: string;
  name: string;
  original_number: string;
  aliases: string;
  manufacturer: string;
  category: string;
  reviewed_at: Date;
  media: {
    id: string;
    view_type: string;
    attribution: string;
    licence: string;
    illustrative: boolean;
  }[];
  claims: {
    kind: string;
    label: string;
    value: string;
    public_source: string;
  }[];
};
export async function details(id: string): Promise<Detail | null> {
  const r = await pool().query(
    "SELECT p.id,p.name,p.original_number,p.aliases,p.reviewed_at,m.name AS manufacturer,c.name AS category FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id JOIN categories c ON c.id=p.category_id WHERE p.id=$1 AND p.state='published'",
    [uuid.parse(id)],
  );
  if (!r.rowCount) return null;
  const [media, claims] = await Promise.all([
    pool().query(
      "SELECT id,view_type,attribution,licence,illustrative FROM part_media WHERE part_id=$1 AND approved_at IS NOT NULL ORDER BY created_at",
      [id],
    ),
    pool().query(
      "SELECT kind,label,value,public_source,vehicle_model,alternative FROM part_claims WHERE part_id=$1 AND approved_at IS NOT NULL ORDER BY kind,label",
      [id],
    ),
  ]);
  return { ...r.rows[0], media: media.rows, claims: claims.rows } as Detail;
}
