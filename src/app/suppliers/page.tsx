import { availabilityReport } from "@/modules/procurement/availability";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pool } from "@/server/db";
import { uuid } from "@/server/catalogue";
import { details } from "@/server/discovery";
import { exactSuppliers } from "@/server/supplier-discovery";

export const dynamic = "force-dynamic";

export default async function Suppliers({
  searchParams,
}: {
  searchParams: Promise<{ region?: string; category?: string; part?: string }>;
}) {
  const p = await searchParams;
  const region = (typeof p.region === "string" ? p.region : "")
      .trim()
      .slice(0, 160),
    category = (p.category ?? "").slice(0, 160);
  if (p.part && !uuid.safeParse(p.part).success) notFound();
  const part = p.part ? await details(p.part) : null;
  if (p.part && !part) notFound();
  const results = part
    ? await exactSuppliers(part.id, region)
    : (
        await pool().query("SELECT * FROM supplier_directory($1,$2)", [
          region,
          category,
        ])
      ).rows;
  const report = results ? availabilityReport(results) : null;
  const rows = report?.ordered ?? null;
  const quoteLink = (region: string) =>
    "/operations/?" +
    new URLSearchParams({ part: part!.id, region, section: "rfq" }) +
    "#rfq";
  return (
    <main id="main" className="content pilot-section">
      <p className="kicker">Supplier discovery</p>
      <h1>Supplier directory</h1>
      <p>Reviewed supplier businesses with published catalogue listings.</p>
      {part && (
        <section className="workspace-panel">
          <h2>{part.name}</h2>
          <p>
            {part.manufacturer} · {part.original_number}
          </p>
          <div className="actions">
            <Link href={"/discover/" + part.id + "/"}>View part details</Link>
            <Link className="button primary" href={quoteLink(region)}>
              Request quotation
            </Link>
          </div>
        </section>
      )}
      <form className="task" action="/suppliers/">
        {part && <input type="hidden" name="part" value={part.id} />}
        <label>
          Service region
          <input name="region" defaultValue={region} maxLength={160} />
        </label>
        {!part && (
          <label>
            Product category
            <input name="category" defaultValue={category} maxLength={160} />
          </label>
        )}
        <div className="actions">
          <button className="button primary">Filter suppliers</button>
          {(region || category) && (
            <Link
              className="text-link"
              href={part ? "/suppliers/?part=" + part.id : "/suppliers/"}
            >
              Clear filters
            </Link>
          )}
        </div>
      </form>
      <p className="management-hint">
        Availability is supplier-reported, not a stock guarantee. Exact
        quantities, prices and verification contacts are private.
      </p>
      {rows && rows.length > 0 && (
        <p>
          <strong>{report?.summary}</strong>. Reports older than seven days need
          confirmation.
        </p>
      )}
      {part && region && rows && (
        <Link className="text-link" href={"/suppliers/?part=" + part.id}>
          Check this part across all regions
        </Link>
      )}
      {rows?.map((r, i) => (
        <article className="workspace-panel" key={i}>
          <h3>{r.supplier_name}</h3>
          <p>
            {r.region} · {r.product} · {r.category}
          </p>
          <p>
            {r.availability} · Updated{" "}
            {new Date(r.updated_at).toISOString().slice(0, 10)}
          </p>
          {part && (
            <Link className="text-link" href={quoteLink(r.region)}>
              Request quotes in this region
            </Link>
          )}
        </article>
      ))}
      {rows === null && (
        <p>Exact-part supplier discovery is not available yet.</p>
      )}
      {rows?.length === 0 && (
        <p>No reviewed supplier listing matches these filters.</p>
      )}
      {part && (
        <p>
          An RFQ is sent to eligible verified suppliers for this exact part and
          region; it is not a direct order or a promise from one seller.
        </p>
      )}
      <Link className="text-link" href="/supplier/">
        Manage or register a supplier business
      </Link>
      <Link className="text-link" href="/discover/">
        Search parts catalogue
      </Link>
    </main>
  );
}
