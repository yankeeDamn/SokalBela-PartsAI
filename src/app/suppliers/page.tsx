import { pool } from "@/server/db";
export const dynamic = "force-dynamic";
export default async function Suppliers({
  searchParams,
}: {
  searchParams: Promise<{ region?: string; category?: string }>;
}) {
  const p = await searchParams;
  const region = (p.region ?? "").slice(0, 160),
    category = (p.category ?? "").slice(0, 160);
  const rows = (
    await pool().query("SELECT * FROM supplier_directory($1,$2)", [
      region,
      category,
    ])
  ).rows;
  return (
    <main id="main" className="content document">
      <h1>Supplier directory</h1>
      <p>Reviewed supplier businesses with published catalogue listings.</p>
      <form className="task">
        <label>
          Service region
          <input name="region" defaultValue={region} />
        </label>
        <label>
          Product category
          <input name="category" defaultValue={category} />
        </label>
        <button className="button primary">Filter suppliers</button>
      </form>
      {rows.map((r, i) => (
        <article className="workspace-panel" key={i}>
          <h3>{r.supplier_name}</h3>
          <p>
            {r.region} · {r.product} · {r.category}
          </p>
          <p>
            {r.availability} ·{" "}
            {new Date(r.updated_at).toISOString().slice(0, 10)}
          </p>
        </article>
      ))}
      {!rows.length && (
        <p>No reviewed supplier listing matches these filters.</p>
      )}
    </main>
  );
}
