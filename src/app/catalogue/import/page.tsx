import { AdminFrame } from "@/components/admin/AdminFrame";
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
  searchParams: Promise<{ org?: string; format?: string; from?: string }>;
}) {
  const { org: requested, format, from } = await searchParams;
  const session = await portalSession("import", requested);
  if (!session?.org)
    return <PortalEntry title="Catalogue import" signedIn={Boolean(session)} />;
  const { org, user } = session;
  if (format !== undefined && !Object.hasOwn(formats, format)) notFound();
  const options = await portalData("import", user.id, org.id, async (ctx) => {
    const inAdmin = from === "admin" && ctx.grants.includes("admin");
    if (format === "spreadsheet")
      return { manufacturers: [], categories: [], inAdmin };
    const makes = await ctx.db.query(
      "SELECT name FROM manufacturers WHERE archived_at IS NULL ORDER BY name LIMIT 250",
    );
    const cats = await ctx.db.query(
      "SELECT name FROM categories WHERE archived_at IS NULL ORDER BY name LIMIT 250",
    );
    return {
      inAdmin,
      manufacturers: makes.rows.map((r) => String(r.name)),
      categories: cats.rows.map((r) => String(r.name)),
    };
  });
  return (
    <AdminFrame
      inAdmin={options.inAdmin}
      org={org.id}
      current="Catalogue & Data Studio"
    >
      <Link
        href={
          (options.inAdmin
            ? "/admin/"
            : org.kind === "supplier"
              ? "/supplier/"
              : "/workspace/") +
          "?org=" +
          org.id
        }
      >
        {options.inAdmin ? "Back to Super Admin" : "Back to workspace"}
      </Link>
      <h1>Import a catalogue</h1>
      <p>
        {org.name} · Choose an authorized source, check the extracted rows and
        queue drafts for independent review.
      </p>
      {!format && (
        <section className="workspace-panel">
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
              href={
                "?org=" +
                org.id +
                "&format=" +
                key +
                (options.inAdmin ? "&from=admin" : "")
              }
            >
              {title}
            </Link>
          ))}
        </nav>
      </details>
      {format && (
        <section key={org.id + format} className="workspace-panel">
          <h2>{formats[format as keyof typeof formats]}</h2>
          {format === "spreadsheet" && <Importer guided org={org.id} />}
          {format === "pdf" && (
            <BulkDigitise guided org={org.id} {...options} />
          )}
          {format === "image" && <Digitise guided org={org.id} {...options} />}
        </section>
      )}
      <section className="workspace-panel">
        <h2>After upload</h2>
        <p>
          Process the queued rows, correct any failures, then submit the
          resulting drafts for review.
        </p>
        <div className="actions">
          <Link
            href={"/operations/?org=" + org.id + "&section=imports#imports"}
          >
            Open draft processing queue
          </Link>
          <Link href={"/operations/?org=" + org.id + "&section=review#review"}>
            Open catalogue review
          </Link>
        </div>
      </section>
    </AdminFrame>
  );
}
