import Link from "next/link";
import { Capture } from "@/components/pilot/Capture";
import { search, uuid } from "@/server/catalogue";
import { relatedAssembliesBatch } from "@/server/public-epc";
import { pool } from "@/server/db";

export const dynamic = "force-dynamic";
export default async function Discovery({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    brand?: string;
    category?: string;
    offset?: string;
    camera?: string;
  }>;
}) {
  const p = await searchParams;
  const q = (p.q ?? "").trim().slice(0, 160),
    brand = (p.brand ?? "").trim().slice(0, 160);
  const category = uuid.safeParse(p.category).success ? p.category! : "";
  const offset = Math.min(10000, Math.max(0, parseInt(p.offset ?? "0") || 0));
  const [records, categories] = await Promise.all([
    search(q, category || null, offset, brand),
    pool().query(
      "SELECT id,name FROM categories WHERE archived_at IS NULL ORDER BY name,id",
    ),
  ]);
  const assemblies = await relatedAssembliesBatch(records.map((p) => p.id));
  const filtered = Boolean(q || brand || category);
  const pageLink = (start: number) =>
    "/discover/?" +
    new URLSearchParams({ q, brand, category, offset: String(start) }) +
    "#results";
  return (
    <main
      id="main"
      className="content management-page customer-journey phase-m-customer"
    >
      <header className="catalogue-finder">
        <div>
          <p className="kicker">Intelligent parts discovery</p>
          <h1>Find a spare part</h1>
          <p className="customer-lead">
            Search published identities by number, name or known alias.
          </p>
          <form action="/discover/" className="finder-form">
            <label htmlFor="part-query">Part number, name or alias</label>
            <div className="finder-row">
              <input
                id="part-query"
                name="q"
                type="search"
                defaultValue={q}
                maxLength={160}
                placeholder="Part number or name, e.g. wheel bearing"
              />
              <button className="button primary">Find parts</button>
            </div>
            <details open={Boolean(brand || category) || undefined}>
              <summary>Filter by manufacturer or category</summary>
              <div className="finder-filters">
                <label>
                  Manufacturer (optional)
                  <input name="brand" defaultValue={brand} maxLength={160} />
                </label>
                <label>
                  Category
                  <select name="category" defaultValue={category}>
                    <option value="">All categories</option>
                    {categories.rows.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </details>
          </form>
        </div>
        <aside>
          <p className="kicker">Visual search / OCR</p>
          <h2>Have a part in hand?</h2>
          <p>
            Use your camera or upload a photo to read a printed marking or
            barcode. Confirm the text before searching.
          </p>
          <Link
            className="button secondary"
            href={
              "/discover/?" +
              new URLSearchParams({ q, brand, category, camera: "1" }) +
              "#camera"
            }
          >
            Identify with a photo
          </Link>
        </aside>
      </header>
      {p.camera === "1" && (
        <details className="workspace-panel" id="camera" open>
          <summary>Identify a part with your camera</summary>
          <Capture
            initialMarking={q}
            brand={brand}
            category={category}
            key={JSON.stringify([q, brand, category])}
          />
        </details>
      )}
      <div className="customer-section-heading" id="results">
        <h2>{filtered ? "Search results" : "Published parts catalogue"}</h2>
        {filtered && (
          <Link className="text-link" href="/discover/">
            Clear filters
          </Link>
        )}
      </div>
      <p className="customer-trust">
        {records.length} results on this page
        {q ? " · Search: " + q : ""}. Check technical evidence before ordering.
      </p>
      {records.length > 0 ? (
        <div className="part-results">
          {records.map((part) => (
            <article className="part-result" key={part.id}>
              <div className="customer-card-heading">
                <p className="part-number">{part.original_number}</p>
                <span className="customer-tag">Published</span>
              </div>
              <h3>
                <Link href={"/discover/" + part.id + "/"}>{part.name}</Link>
              </h3>
              <p>
                {part.manufacturer} · {part.category}
              </p>
              <p>
                {part.independently_reviewed
                  ? "Independently reviewed identity"
                  : "Independent identity review not recorded"}
              </p>
              {q && <small className="customer-tag">{part.match}</small>}
              <div className="actions customer-result-actions">
                <Link
                  className="button primary"
                  href={"/discover/" + part.id + "/"}
                >
                  View part details
                </Link>
                {assemblies.get(part.id)?.map((assembly) => (
                  <Link
                    key={assembly.id}
                    className="button secondary"
                    href={"/assemblies/" + assembly.id + "/?part=" + part.id}
                  >
                    View 2D catalogue · {assembly.title}
                  </Link>
                ))}
                <Link
                  className="button secondary"
                  href={"/suppliers/?part=" + part.id}
                >
                  Find verified suppliers
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="workspace-panel search-empty">
          <h3>
            {offset
              ? "No more results on this page."
              : filtered
                ? "No published matches."
                : "No parts published yet."}
          </h3>
          <p>
            {filtered
              ? "Try the number stamped on the part, remove a filter, or ask your workshop to identify it."
              : "Use a label photo to read the marking, then send the text to your workshop for identification."}
          </p>
          <Link
            className="button secondary"
            href={
              "/operations/?" +
              new URLSearchParams({ section: "capture", marking: q }) +
              "#capture"
            }
          >
            Request part identification
          </Link>
        </section>
      )}
      {(offset > 0 || records.length === 25) && (
        <nav className="actions" aria-label="Catalogue results pages">
          {offset > 0 && (
            <Link
              className="text-link"
              href={pageLink(Math.max(0, offset - 25))}
            >
              Previous results
            </Link>
          )}
          {records.length === 25 && offset < 10000 && (
            <Link className="text-link" href={pageLink(offset + 25)}>
              Next results
            </Link>
          )}
        </nav>
      )}
    </main>
  );
}
