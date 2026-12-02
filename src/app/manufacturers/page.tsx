import { pool } from "@/server/db";
export const dynamic = "force-dynamic";
export default async function Manufacturers() {
  const r = await pool().query(
    "SELECT m.name,count(p.id) AS parts FROM manufacturers m JOIN parts p ON p.manufacturer_id=m.id AND p.state='published' GROUP BY m.id ORDER BY m.name LIMIT 100",
  );
  return (
    <main id="main" className="content document">
      <h1>Catalogue manufacturers</h1>
      <p>
        Manufacturers represented in published records. Listings identify
        products and do not establish dealership authorization.
      </p>
      {r.rows.map((x) => (
        <p key={x.name}>
          {x.name} · {x.parts} published
        </p>
      ))}
      {!r.rowCount && <p>No published manufacturer records yet.</p>}
    </main>
  );
}
