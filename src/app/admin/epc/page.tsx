import { AdminShell } from "@/components/admin/AdminShell";
import Link from "next/link";
import { redirect } from "next/navigation";
import { portalSession, portalData } from "@/server/portals";
import { epcData } from "@/server/epc";
import { Task } from "@/components/pilot/Forms";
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
          positions. HTML and executable scripts are not accepted. New imports
          remain private until explicitly authorized.
        </p>
        <EpcUpload org={org.id} manufacturers={data.manufacturers} />
      </details>
      <section className="workspace-panel">
        <h2>Assembly library</h2>
        {!data.assemblies.length && <p>No assemblies yet.</p>}
        {data.assemblies.map((a) => (
          <article key={a.id}>
            <h3>{a.title}</h3>
            <p>
              {a.manufacturer} ·{" "}
              {a.archived ? "Archived" : a.published ? "Released" : "Private"}
            </p>
            <Link href={"/admin/epc/" + scope + "&assembly=" + a.id}>
              Open assembly
            </Link>
          </article>
        ))}
      </section>
      {data.selected && !data.selected.archived && (
        <section className="workspace-panel">
          <h2>Customer catalogue release</h2>
          <p>
            Only eligible published master parts are linked publicly. Review all
            diagram content and mappings, and confirm rights for the entire
            image and component data before release. This is not an independent
            fitment approval.
          </p>
          {data.selected.published ? (
            <>
              <Link href={"/assemblies/" + data.selected.id + "/"}>
                Open customer assembly
              </Link>
              <Task
                title="Withdraw customer assembly"
                op="epc"
                org={org.id}
                fixed={{ operation: "unpublish", id: data.selected.id }}
              />
            </>
          ) : (
            <Task
              title="Release customer assembly"
              op="epc"
              org={org.id}
              fixed={{ operation: "publish", id: data.selected.id }}
              fields={[
                { key: "attribution", label: "Public source attribution" },
                {
                  key: "permission",
                  label: "Confirmed public display permission reference",
                },
                {
                  key: "confirmation",
                  label: "Type PUBLISH after checking rights and all mappings",
                },
              ]}
            />
          )}
          <p>
            Editing hotspot positions or archiving the assembly withdraws the
            release automatically.
          </p>
        </section>
      )}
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
