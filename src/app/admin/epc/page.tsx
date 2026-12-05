import { AdminShell } from "@/components/admin/AdminShell";
import Link from "next/link";
import { redirect } from "next/navigation";
import { portalSession, portalData } from "@/server/portals";
import { epcData } from "@/server/epc";
import { EpcUpload, EpcViewer } from "@/components/pilot/EpcStudio";

export const dynamic = "force-dynamic";

export default async function EpcPage({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; assembly?: string }>;
}) {
  const { org: requested, assembly } = await searchParams;
  const session = await portalSession("admin", requested);
  if (!session?.org) redirect("/admin/");
  const { org, user } = session;
  const data = await portalData("admin", user.id, org.id, (ctx) =>
    epcData(ctx, assembly),
  );
  const scope = "?org=" + org.id;
  return (
    <AdminShell org={org.id} current="Catalogue & Data Studio">
      <header className="portal-hero">
        <p className="kicker">Automotive master database</p>
        <h1>Electronic Parts Catalogue Studio</h1>
        <p>
          Import assembly diagrams, inspect components and map existing spare
          parts in a private workspace.
        </p>
        <Link className="button secondary" href={"/admin/" + scope}>
          Back to Super Admin
        </Link>
      </header>
      <details className="workspace-panel">
        <summary>Import assembly diagram</summary>
        <p>
          Use a JSON package with an embedded image and source component
          positions. HTML and executable scripts are not accepted. Public
          publication is disabled in this pilot.
        </p>
        <EpcUpload org={org.id} manufacturers={data.manufacturers} />
      </details>
      <section className="workspace-panel">
        <h2>Assembly library</h2>
        {!data.assemblies.length && <p>No private assemblies yet.</p>}
        {data.assemblies.map((a) => (
          <article key={a.id}>
            <h3>{a.title}</h3>
            <p>
              {a.manufacturer} · {a.archived ? "Archived" : "Private"}
            </p>
            <Link href={"/admin/epc/" + scope + "&assembly=" + a.id}>
              Open assembly
            </Link>
          </article>
        ))}
      </section>
      {data.selected && (
        <EpcViewer
          key={data.selected.id}
          org={org.id}
          assembly={data.selected}
        />
      )}
    </AdminShell>
  );
}
