import Link from "next/link";
import { redirect } from "next/navigation";
import { portalSession, portalData } from "@/server/portals";
import { epcData } from "@/server/epc";
import { OriginalDiagram } from "@/components/pilot/OriginalDiagram";
import { EpcImageMapping } from "@/components/pilot/EpcImageMapping";
import { CustomerEpc } from "@/components/pilot/CustomerEpc";
import { Task } from "@/components/pilot/Forms";
import { EpcUpload, EpcViewer } from "@/components/pilot/EpcStudio";

export const dynamic = "force-dynamic";

export default async function EpcPage({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; assembly?: string; preview?: string }>;
}) {
  const { org: requested, assembly, preview } = await searchParams;
  const session = await portalSession("admin", requested);
  if (!session?.org) redirect("/admin/");
  const { org, user } = session;
  const data = await portalData("admin", user.id, org.id, (ctx) =>
    epcData(ctx, assembly),
  );
  const scope = "?org=" + org.id;
  const selected = data.selected;
  return (
    <main id="main" className="content management-page portal-page">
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
      <details className="workspace-panel">
        <summary>Build original interactive diagram</summary>
        <OriginalDiagram org={org.id} manufacturers={data.manufacturers} />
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
      {selected?.draft && (
        <section className="workspace-panel">
          <h2>Manage saved replacement draft</h2>
          <p>
            Archive to keep this draft for later, or discard only the replacement
            image and mapping progress. The original assembly and master parts
            are preserved. Discard does not republish the original.
          </p>
          <Task
            title={selected.archived ? "Restore assembly" : "Archive assembly"}
            op="epc"
            org={org.id}
            fixed={{
              operation: selected.archived ? "restore" : "archive",
              id: selected.id,
            }}
          />
          {!selected.archived && (
            <Task
              key={selected.revision}
              title="Discard replacement draft"
              op="epc"
              org={org.id}
              fixed={{
                operation: "discard-replacement-draft",
                id: selected.id,
                revision: selected.revision,
              }}
              fields={[
                { key: "confirmation", label: "Type DISCARD to confirm" },
              ]}
            />
          )}
        </section>
      )}
      {selected && !selected.archived && (
        <details className="workspace-panel" open={Boolean(selected.draft)}>
          <summary>Replace diagram and map components</summary>
          {selected.replacementReady && selected.draftReady ? (
            <EpcImageMapping
              key={selected.id + ":" + selected.revision}
              org={org.id}
              id={selected.id}
              revision={selected.revision}
              items={selected.items}
              draft={selected.draft}
            />
          ) : (
            <p>Private replacement drafts require staging migration 015.</p>
          )}
        </details>
      )}
      {selected && !selected.archived && (
        <section className="workspace-panel">
          <h2>Customer catalogue release</h2>
          <p>
            Only eligible published master parts are linked publicly. Review all
            diagram content and mappings, and confirm rights for the entire
            image and component data before release. This is not an independent
            fitment approval.
          </p>
          <p>
            {selected.readiness.filter((r) => r.reason === "Eligible").length}{" "}
            eligible component entries out of {selected.items.length}. Display
            rights and mappings still require manual confirmation.
          </p>
          {selected.draft ? (
            <p role="status">
              Replacement draft saved. Complete every marker and review the
              replacement before preview or release.
            </p>
          ) : (
            <Link
              className="button secondary"
              href={
                "/admin/epc/" +
                scope +
                "&assembly=" +
                selected.id +
                "&preview=1#customer-preview"
              }
            >
              Customer Preview
            </Link>
          )}
          <details>
            <summary>Publication readiness by component</summary>
            {selected.readiness.map((r) => {
              const item = selected.items.find((i) => i.item === r.item);
              const part = selected.links.find((l) => l.item === r.item)?.part;
              return (
                <article key={r.item}>
                  <strong>
                    {r.item} · {item?.number} · {item?.name}
                  </strong>
                  <p>{r.reason}</p>
                  {part && (
                    <Link href={"/admin/parts/" + scope + "&part=" + part.id}>
                      Review master part and permission
                    </Link>
                  )}
                </article>
              );
            })}
          </details>
          {selected.draft ? (
            <p>
              Customer release is blocked while a replacement draft is pending.
            </p>
          ) : selected.published ? (
            <>
              <Link href={"/assemblies/" + selected.id + "/"}>
                Open customer assembly
              </Link>
              <Task
                title="Withdraw customer assembly"
                op="epc"
                org={org.id}
                fixed={{ operation: "unpublish", id: selected.id }}
              />
            </>
          ) : (
            <Task
              title="Release customer assembly"
              op="epc"
              org={org.id}
              fixed={{ operation: "publish", id: selected.id }}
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
            Editing hotspot positions, replacing the diagram or archiving the
            assembly withdraws the release automatically.
          </p>
        </section>
      )}
      {preview === "1" && selected && !selected.archived && !selected.draft && (
        <section id="customer-preview">
          <h2>Private customer preview</h2>
          <p>
            Administrator only. Includes draft components for visual evaluation.
            Nothing is published.
          </p>
          <CustomerEpc
            key={selected.id}
            image={selected.image}
            preview
            items={selected.items.map((i) => ({
              item: i.item,
              number: i.number,
              name: i.name,
              quantity: i.quantity,
              wear: i.wear,
              points: i.points,
              region: i.region,
              part_id:
                selected.links.find((l) => l.item === i.item)?.part?.id ?? "",
            }))}
          />
        </section>
      )}
      {selected && !selected.draft && (
        <EpcViewer key={selected.id} org={org.id} assembly={selected} />
      )}
    </main>
  );
}
