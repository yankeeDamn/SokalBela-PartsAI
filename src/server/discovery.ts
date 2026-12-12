import { publishedClaim } from "./published-claims";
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
  independently_reviewed: boolean;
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
    vehicle_model: string | null;
    alternative: string | null;
  }[];
};
export async function details(id: string): Promise<Detail | null> {
  const r = await pool().query(
    "SELECT p.id,p.name,p.original_number,p.aliases,p.reviewed_at,(p.reviewer IS NOT NULL AND p.reviewer<>p.contributor) AS independently_reviewed,m.name AS manufacturer,c.name AS category FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id JOIN categories c ON c.id=p.category_id WHERE p.id=$1 AND p.state='published'",
    [uuid.parse(id)],
  );
  if (!r.rowCount) return null;
  const [media, claims] = await Promise.all([
    pool().query(
      "SELECT id,view_type,attribution,licence,illustrative FROM part_media WHERE part_id=$1 AND approved_at IS NOT NULL AND removed_at IS NULL ORDER BY is_primary DESC,illustrative,approved_at DESC,created_at DESC,id",
      [id],
    ),
    pool().query(
      `SELECT k.kind,k.label,k.value,k.public_source,
        CASE WHEN k.kind='compatibility' THEN k.vehicle_model END AS vehicle_model,
        CASE WHEN k.kind='alternative' THEN k.alternative END AS alternative
       FROM part_claims k WHERE k.part_id=$1 AND ${publishedClaim} ORDER BY k.kind,k.label,k.id`,
      [id],
    ),
  ]);
  return { ...r.rows[0], media: media.rows, claims: claims.rows } as Detail;
}
