import { PhotoViewer } from "@/components/pilot/PhotoViewer";
import { availabilityReport } from "@/modules/procurement/availability";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { uuid } from "@/server/catalogue";
import { details } from "@/server/discovery";
import { exactSuppliers } from "@/server/supplier-discovery";
import { relatedAssemblies } from "@/server/public-epc";
import { SharePart } from "@/components/pilot/SharePart";
export const dynamic = "force-dynamic";

const evidenceGroups = [
  ["oem", "Reviewed OEM cross-references"],
  ["specification", "Technical specifications"],
  ["compatibility", "Vehicle fitment"],
  ["alternative", "Approved alternatives"],
] as const;

export default async function Part({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const p = await details(id);
  if (!p) notFound();
  const [results, assemblies] = await Promise.all([
    exactSuppliers(id),
    relatedAssemblies(id),
  ]);
  const report = results ? availabilityReport(results) : null;
  const suppliers = report?.ordered ?? null;
  return (
    <main
      id="main"
      className="content pilot-section portal-page customer-journey phase-m-customer customer-part"
    >
      <Link className="text-link" href="/discover/">
        Back to parts search
      </Link>
      <header className="portal-hero customer-command">
        <p className="kicker">Published identity / Part intelligence</p>
        <h1>{p.name}</h1>
        <p>
          {p.original_number} · {p.manufacturer}
        </p>
        <div className="actions customer-action-row">
          <a className="button primary" href="#supplier-listings">
            View supplier listings
          </a>
          <Link
            className="button secondary"
            href={"/operations/?part=" + id + "&section=rfq#rfq"}
          >
            Request quotation
          </Link>
          <SharePart id={id} name={p.name} number={p.original_number} />
        </div>
      </header>
      <nav className="phase-m-steps" aria-label="Part detail sections">
        <a href="#part-identity">Identity</a>
        {assemblies.length > 0 && <a href="#part-assemblies">2D assemblies</a>}
        <a href="#part-images">Images</a>
        <a href="#part-oem">OEM references</a>
        <a href="#part-specification">Specifications</a>
        <a href="#part-compatibility">Fitment</a>
        <a href="#part-alternative">Alternatives</a>
        <a href="#supplier-listings">Suppliers</a>
      </nav>
      <section
        className="workspace-panel"
        id="part-identity"
        aria-label="Part identity"
      >
        <h2>{p.original_number}</h2>
        <p>
          {p.manufacturer} · {p.category}
        </p>
        <p>
          {p.independently_reviewed
            ? "Independently reviewed identity"
            : "Published identity — independent review not recorded"}
          {p.reviewed_at
            ? " · " + new Date(p.reviewed_at).toISOString().slice(0, 10)
            : ""}
          .
        </p>
        <small>Catalogue ID: {id}</small>
        <div className="actions">
          <Link className="button secondary" href={"/compare/?a=" + id}>
            Compare parts
          </Link>
          <Link className="button primary" href={"/suppliers/?part=" + id}>
            Find verified suppliers
          </Link>
        </div>
      </section>
      {assemblies.length > 0 && (
        <section
          className="workspace-panel"
          id="part-assemblies"
          aria-label="Related assemblies"
        >
          <h2>Explore related components</h2>
          <p>
            Open the source assembly to discover other published spare parts.
          </p>
          <div className="customer-assembly-grid">
            {assemblies.map((assembly) => (
              <article key={assembly.id}>
                <h3>{assembly.title}</h3>
                <p>{assembly.manufacturer}</p>
                <Link
                  className="button primary"
                  href={"/assemblies/" + assembly.id + "/?part=" + id}
                >
                  View complete assembly
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}
      <section
        className="workspace-panel"
        id="supplier-listings"
        aria-label="Verified suppliers for this part"
      >
        <h2>Verified suppliers for this part</h2>
        {suppliers && suppliers.length > 0 && (
          <p>
            <strong>{report?.summary}</strong>. Reports older than seven days
            need confirmation.
          </p>
        )}
        {suppliers === null ? (
          <p>Exact-part supplier discovery is not available yet.</p>
        ) : suppliers.length === 0 ? (
          <div className="customer-empty-state">
            <p>No verified supplier listings for this part yet.</p>
            <p>Check the part number before searching other published parts.</p>
            <Link className="button secondary" href="/discover/">
              Continue parts search
            </Link>
          </div>
        ) : (
          suppliers.map((supplier, index) => (
            <article key={index} className="supplier-match">
              <h3>{supplier.supplier_name}</h3>
              <p>
                {supplier.region} · {supplier.availability}
              </p>
              <p>
                Updated{" "}
                {new Date(supplier.updated_at).toISOString().slice(0, 10)}
              </p>
              <Link
                className="text-link"
                href={
                  "/operations/?" +
                  new URLSearchParams({
                    part: id,
                    region: supplier.region,
                    section: "rfq",
                  }) +
                  "#rfq"
                }
              >
                Request quotes in this region
              </Link>
            </article>
          ))
        )}
        <p>
          Availability is supplier-reported. Prices and contact verification
          evidence remain private.
        </p>
        <Link className="text-link" href={"/suppliers/?part=" + id}>
          Filter suppliers by region
        </Link>
      </section>
      <section className="workspace-panel" id="part-images">
        <h2>Technical images</h2>
        {!p.media.length && <p>No approved technical images yet.</p>}
        <div className="customer-image-grid">
          {p.media.map((m) => (
            <figure key={m.id}>
              <PhotoViewer
                src={"/api/media/" + m.id}
                label={m.view_type + " · " + m.attribution}
              >
                <Image
                  unoptimized
                  src={"/api/media/" + m.id + "?thumb=1"}
                  alt={m.view_type + " · " + m.attribution}
                  height={240}
                  width={300}
                  style={{ maxWidth: "100%", height: "auto" }}
                />
              </PhotoViewer>
              <figcaption>
                {m.illustrative ? "Illustrative · " : ""}
                {m.view_type} · {m.attribution} · {m.licence}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
      {evidenceGroups.map(([kind, heading]) => {
        const claims = p.claims.filter((c) => c.kind === kind);
        return (
          <section className="workspace-panel" id={"part-" + kind} key={kind}>
            <h2>{heading}</h2>
            {!claims.length && <p>No reviewed evidence available.</p>}
            {claims.map((c, i) => (
              <article key={i}>
                <p>
                  <strong>{c.label}</strong> · {c.value}
                </p>
                <small>Evidence: {c.public_source}</small>
                {kind === "alternative" && c.alternative && (
                  <p>
                    <Link href={"/discover/" + c.alternative + "/"}>
                      View reviewed alternative
                    </Link>
                  </p>
                )}
              </article>
            ))}
            {kind === "compatibility" && !claims.length && (
              <p>Vehicle fitment is unverified.</p>
            )}
            {kind === "alternative" && (
              <p>Check application and dimensions before substitution.</p>
            )}
          </section>
        );
      })}
      <p>
        Publication does not establish universal fitment, current stock or
        interchangeability.
      </p>
    </main>
  );
}
