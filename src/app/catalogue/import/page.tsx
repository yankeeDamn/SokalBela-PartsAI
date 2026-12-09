import Link from "next/link";
import { notFound } from "next/navigation";
import { portalSession, portalData } from "@/server/portals";
import { PortalEntry } from "@/components/pilot/PortalEntry";
import { CatalogueUpload } from "@/components/pilot/CatalogueUpload";
import { Importer } from "@/components/pilot/Importer";
import { BulkDigitise } from "@/components/pilot/BulkDigitise";
import { Digitise } from "@/components/pilot/Digitise";
export const dynamic = "force-dynamic";
const formats = {
  spreadsheet: "CSV or Excel",
  pdf: "PDF price list",
  image: "Scanned page or image",
} as const;
export default async function ImportCatalogue({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; format?: string }>;
}) {
  const { org: requested, format } = await searchParams;
  const session = await portalSession("import", requested);
  if (!session?.org)
    return <PortalEntry title="Catalogue import" signedIn={Boolean(session)} />;
  const { org, user } = session;
  if (format !== undefined && !Object.hasOwn(formats, format)) notFound();
  const options = await portalData("import", user.id, org.id, async (ctx) => {
    if (format === "spreadsheet") return { manufacturers: [], categories: [] };
    const makes = await ctx.db.query(
      "SELECT name FROM manufacturers WHERE archived_at IS NULL ORDER BY name LIMIT 250",
    );
    const cats = await ctx.db.query(
      "SELECT name FROM categories WHERE archived_at IS NULL ORDER BY name LIMIT 250",
    );
    return {
      manufacturers: makes.rows.map((r) => String(r.name)),
      categories: cats.rows.map((r) => String(r.name)),
    };
  });
  return (
    <main className="content management-page phase-m-admin" id="main">
      <Link
        href={
          (org.kind === "supplier" ? "/supplier/" : "/workspace/") +
          "?org=" +
          org.id
        }
      >
        Back to workspace
      </Link>
      <h1>Import a catalogue</h1>
      <p>
        {org.name} · Choose an authorized source, check the extracted rows and
        queue drafts for independent review.
      </p>
      <nav className="phase-m-steps" aria-label="Catalogue import workflow">
        <a href="#import-source">1. Choose source and review rows</a>
        <a href="#import-next">2. Process drafts</a>
        <Link href={"/operations/?org=" + org.id + "&section=review#review"}>
          3. Independent review
        </Link>
      </nav>
      {!format && (
        <section className="workspace-panel" id="import-source">
          <h2>Upload a source file</h2>
          <p>
            Choose a spreadsheet, PDF or photo. You can check the extracted
            details before queuing drafts.
          </p>
          <CatalogueUpload key={org.id} org={org.id} {...options} />
        </section>
      )}
      <details open={format ? true : undefined}>
        <summary>Choose a format manually</summary>
        <nav className="management-nav" aria-label="Source format">
          {Object.entries(formats).map(([key, title]) => (
            <Link
              key={key}
              aria-current={format === key ? "page" : undefined}
              href={"?org=" + org.id + "&format=" + key}
            >
              {title}
            </Link>
          ))}
        </nav>
      </details>
      {format && (
        <section
          key={org.id + format}
          className="workspace-panel"
          id="import-source"
        >
          <h2>{formats[format as keyof typeof formats]}</h2>
          {format === "spreadsheet" && <Importer org={org.id} />}
          {format === "pdf" && <BulkDigitise org={org.id} {...options} />}
          {format === "image" && <Digitise org={org.id} {...options} />}
        </section>
      )}
      <section className="workspace-panel" id="import-next">
        <h2>After upload — what to do next</h2>
        <p>
          Process the queued rows, correct any failures, then submit the
          resulting drafts for review.
        </p>
        <div className="actions">
          <Link
            className="button primary"
            href={"/operations/?org=" + org.id + "&section=imports#imports"}
          >
            Open draft processing queue
          </Link>
          <Link
            className="button secondary"
            href={"/operations/?org=" + org.id + "&section=review#review"}
          >
            Open catalogue review
          </Link>
        </div>
      </section>
    </main>
  );
}
