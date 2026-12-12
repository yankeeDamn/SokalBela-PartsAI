import { sourceChecks } from "@/modules/epc/master-candidates";
import Link from "next/link";
import { AdminNavigation } from "@/components/pilot/AdminNavigation";
import { redirect } from "next/navigation";
import { portalSession, portalData } from "@/server/portals";
import { epcData } from "@/server/epc";
import { OriginalDiagram } from "@/components/pilot/OriginalDiagram";
import { EpcImageMapping } from "@/components/pilot/EpcImageMapping";
import { CustomerEpc } from "@/components/pilot/CustomerEpc";
import { Task } from "@/components/pilot/Forms";
import { EpcUpload, EpcViewer } from "@/components/pilot/EpcStudio";
import { EpcBulkMasters } from "@/components/pilot/EpcBulkMasters";

export const dynamic = "force-dynamic";

export default async function EpcPage({
  searchParams,
}: {
  searchParams: Promise<{
    org?: string;
    assembly?: string;
    preview?: string;
    step?: string;
  }>;
}) {
  const { org: requested, assembly, preview, step } = await searchParams;
  const session = await portalSession("admin", requested);
  if (!session?.org) redirect("/admin/");
  const { org, user } = session;
  const data = await portalData("admin", user.id, org.id, (ctx) =>
    epcData(ctx, assembly),
  );
  const scope = "?org=" + org.id;
  const selected = data.selected;
  const eligibleCount =
    selected?.readiness.filter((r) => r.reason === "Eligible").length ?? 0;
  const readinessGroups = new Map<string, string[]>();
  for (const entry of selected?.readiness ?? []) {
    const group = readinessGroups.get(entry.reason) ?? [];
    group.push(entry.item);
    readinessGroups.set(entry.reason, group);
  }
  const checks = sourceChecks(selected?.masterCandidates ?? []);
  const itemByRef = new Map(selected?.items.map((item) => [item.item, item]));
  const linkByRef = new Map(selected?.links.map((link) => [link.item, link]));
  const base = "/admin/epc/" + scope;
  const assemblyUrl = selected ? base + "&assembly=" + selected.id : base;
  const exactCount = selected?.links.filter((l) => l.part).length ?? 0;
  const total = selected?.items.length ?? 0;
  const status = selected?.archived
    ? "Archived"
    : selected?.draft
      ? "Mapping draft"
      : selected?.published
        ? "Customer-visible"
        : "Private assembly";
  const next = !selected
    ? data.assemblies.length
      ? {
          title: "Open a saved assembly",
          detail: "Select an assembly in the library to review its status.",
          href: "#epc-library",
          action: "Open assembly library",
        }
      : {
          title: "Create your first assembly",
          detail: "Start with a source PDF or image and a component list.",
          href: base + "&step=build#epc-build",
          action: "Start diagram builder",
        }
    : selected.archived
      ? {
          title: "This assembly is archived",
          detail: "Restore it to continue editing, or delete it permanently.",
          href: "#epc-manage",
          action: "Manage archived assembly",
        }
      : selected.draft
        ? {
            title: "Continue mapping your replacement diagram",
            detail: "Review every marker before completing the private draft.",
            href: assemblyUrl + "&step=map#epc-map",
            action: "Continue mapping",
          }
        : exactCount < total || eligibleCount < total
          ? {
              title:
                "Review " +
                (total - eligibleCount) +
                " components needing attention",
              detail:
                "Resolve exact matches, publication status and rights. Do not guess missing part numbers.",
              href: "#epc-release",
              action: "Review publication blockers",
            }
          : selected.published
            ? {
                title: "Check your customer catalogue",
                detail:
                  "Open the customer view to verify the released diagram.",
                href: "/assemblies/" + selected.id + "/",
                action: "View customer catalogue",
              }
            : {
                title: "Review before publishing",
                detail:
                  "Check the diagram, all markers and display permission.",
                href: "#epc-release",
                action: "Review and publish",
              };
  return (
    <main id="main" className="content management-page portal-page epc-studio">
      <header className="portal-hero">
        <p className="kicker">Automotive master database</p>
        <h1>Electronic Parts Catalogue Studio</h1>
        <p>
          Create an interactive assembly, check component matches and release
          only reviewed catalogue content.
        </p>
        <Link className="button secondary" href={"/admin/" + scope}>
          Back to Super Admin
        </Link>
      </header>
      <AdminNavigation org={org.id} active="epc" />
      <section className="workspace-panel phase-m-next">
        <div>
          <p className="kicker">Recommended next step</p>
          <h2>{next.title}</h2>
          <p>{next.detail}</p>
        </div>
        <Link className="button primary" href={next.href}>
          {next.action}
        </Link>
      </section>
      <nav className="epc-work-areas" aria-label="Catalogue workflow">
        <a href="#epc-library">
          <span>01</span>
          <strong>Create &amp; import</strong>
          <small>Choose a saved assembly or add a source diagram.</small>
        </a>
        {selected && !selected.archived && (
          <>
            <Link
              href={
                selected.draft
                  ? assemblyUrl + "&step=map#epc-map"
                  : "#epc-inspect"
              }
            >
              <span>02</span>
              <strong>Map &amp; inspect</strong>
              <small>Check positions and master part matches.</small>
            </Link>
            <a href="#epc-release">
              <span>03</span>
              <strong>Review &amp; publish</strong>
              <small>{total - eligibleCount} components need attention.</small>
            </a>
          </>
        )}
      </nav>
      {selected && (
        <section className="workspace-panel phase-m-summary">
          <div className="phase-m-heading">
            <h2>{selected.title}</h2>
            <span className="phase-m-pill">{status}</span>
          </div>
          <div className="phase-m-metrics">
            {[
              [total, "Components"],
              [exactCount, "Exact matches"],
              [eligibleCount, "Eligible"],
              [total - eligibleCount, "Need attention"],
            ].map(([value, label]) => (
              <div key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <div className="actions">
            {!selected.archived && !selected.draft && (
              <Link className="button secondary" href="#epc-inspect">
                Inspect diagram and hotspots
              </Link>
            )}
            {selected.published && !selected.draft && !selected.archived && (
              <Link
                className="button primary"
                href={"/assemblies/" + selected.id + "/"}
              >
                Open customer catalogue
              </Link>
            )}
            <Link className="button secondary" href="#epc-manage">
              Manage selected catalogue
            </Link>
          </div>
        </section>
      )}
      <section className="workspace-panel" id="epc-library">
        <div className="phase-m-heading">
          <h2>1. Create &amp; import · Assembly library</h2>
          <span className="phase-m-pill">{data.assemblies.length} saved</span>
        </div>
        {!data.assemblies.length && (
          <p>No assemblies yet. Start with the diagram builder below.</p>
        )}
        <div className="actions">
          <Link
            className="button primary"
            href={base + "&step=build#epc-build"}
          >
            Build from PDF or image
          </Link>
          <Link
            className="button secondary"
            href={base + "&step=import#epc-import"}
          >
            Import mapped JSON
          </Link>
        </div>
        {data.assemblies.map((a) => (
          <article key={a.id}>
            <h3>{a.title}</h3>
            <p>
              {a.manufacturer} ·{" "}
              {a.archived ? "Archived" : a.published ? "Released" : "Private"}
            </p>
            <Link
              className="button secondary"
              aria-current={a.id === selected?.id ? "page" : undefined}
              href={base + "&assembly=" + a.id}
            >
              {a.id === selected?.id ? "Selected assembly" : "Open assembly"}
            </Link>
          </article>
        ))}
      </section>
      <details
        className="workspace-panel phase-m-entry"
        id="epc-import"
        open={step === "import" || undefined}
      >
        <summary>Import assembly diagram</summary>
        <p>
          Use a JSON package with an embedded image and source component
          positions. HTML and executable scripts are not accepted. New imports
          remain private until explicitly authorized.
        </p>
        <EpcUpload org={org.id} manufacturers={data.manufacturers} />
      </details>
      <details
        className="workspace-panel phase-m-entry"
        id="epc-build"
        open={step === "build" || undefined}
      >
        <summary>Build original interactive diagram</summary>
        <p>
          Start with a manufacturer PDF or image and a component list. Review
          suggested positions before saving a private assembly.
        </p>
        <OriginalDiagram org={org.id} manufacturers={data.manufacturers} />
      </details>
      {selected && !selected.archived && (
        <details
          className="workspace-panel"
          id="epc-map"
          open={Boolean(selected.draft) || step === "map"}
        >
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
      {selected && !selected.draft && (
        <div id="epc-inspect">
          <p className="kicker">2. Map &amp; inspect</p>
          <EpcViewer key={selected.id} org={org.id} assembly={selected} />
        </div>
      )}
      {selected &&
        !selected.archived &&
        !selected.published &&
        !selected.draft && (
          <EpcBulkMasters
            key={selected.id + ":" + selected.revision}
            org={org.id}
            id={selected.id}
            revision={selected.revision}
            candidates={selected.masterCandidates}
            categories={selected.categories}
          />
        )}
      {selected && !selected.archived && (
        <section className="workspace-panel" id="epc-release">
          <p className="kicker">3. Review &amp; publish</p>
          <h2>Customer catalogue release</h2>
          <p>
            Only eligible published master parts are linked publicly. Review all
            diagram content and mappings, and confirm rights for the entire
            image and component data before release. This is not an independent
            fitment approval.
          </p>
          <div className="epc-release-progress">
            <p>
              <strong>
                {eligibleCount} of {total} eligible
              </strong>{" "}
              · {total - eligibleCount} require attention
            </p>
            <progress
              aria-label="Component publication eligibility"
              value={eligibleCount}
              max={Math.max(1, total)}
            />
            <small>
              Eligibility is not confirmation of a complete customer release.
            </small>
          </div>
          <p>Display rights and mappings still require manual confirmation.</p>
          {!selected.draft && !selected.published && (
            <div className="actions flex-wrap">
              <Link
                className="button primary"
                href={
                  "/operations/" +
                  scope +
                  "&section=review&assembly=" +
                  selected.id +
                  "#review"
                }
              >
                Bulk verify and publish master parts
              </Link>
              <p>
                Submit drafts, assign an independent reviewer, record evidence
                and publish verified records. Return here to release the
                interactive assembly.
              </p>
            </div>
          )}
          {!selected.published && !selected.draft && (
            <a className="button secondary" href="#epc-master-drafts">
              Bulk create master parts
            </a>
          )}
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
          <section>
            <h3>Publication readiness by component</h3>
            {checks.length > 0 && (
              <details className="phase-m-readiness" open>
                <summary>
                  Check original catalogue (
                  {checks.reduce((total, c) => total + c.references.length, 0)}{" "}
                  references)
                </summary>
                <p>
                  Source checks can overlap the publication counts below. An
                  eligible number match alone does not verify identity or
                  fitment.
                </p>
                {checks.map((check) => (
                  <article key={check.references[0]}>
                    <strong>{check.reason}</strong>
                    <ul>
                      {check.references.map((ref) => {
                        const row = itemByRef.get(ref);
                        return (
                          <li key={ref}>
                            Ref {ref} · {row?.number || "No printed number"} ·{" "}
                            {row?.name}
                          </li>
                        );
                      })}
                    </ul>
                    <p>{check.guidance}</p>
                  </article>
                ))}
              </details>
            )}
            {Array.from(readinessGroups.entries())
              .sort(
                ([a], [b]) =>
                  Number(a === "Eligible") - Number(b === "Eligible"),
              )
              .map(([reason, references]) => (
                <details key={reason} className="phase-m-readiness">
                  <summary>
                    {reason} ({references.length})
                  </summary>
                  <p>
                    {reason === "Eligible"
                      ? "These components meet the current master part eligibility checks."
                      : "Review the affected master records before releasing these components."}
                  </p>
                  {reason === "No exact master part" &&
                    !selected.published &&
                    !selected.draft && (
                      <a className="button secondary" href="#epc-master-drafts">
                        Check candidates for draft creation
                      </a>
                    )}
                  {reason === "Part not published" &&
                    !selected.archived &&
                    !selected.draft && (
                      <Link
                        className="button secondary"
                        href={
                          "/operations/" +
                          scope +
                          "&section=review&assembly=" +
                          selected.id +
                          "#review"
                        }
                      >
                        Open independent verification
                      </Link>
                    )}
                  {references.map((reference) => {
                    const item = itemByRef.get(reference);
                    const part = linkByRef.get(reference)?.part;
                    return (
                      <article key={reference}>
                        <strong>
                          {reference} · {item?.number} · {item?.name}
                        </strong>
                        {part ? (
                          <p>
                            <Link
                              href={
                                "/admin/parts/" + scope + "&part=" + part.id
                              }
                            >
                              Review master part and permission
                            </Link>
                          </p>
                        ) : (
                          <p>
                            <Link href={"/admin/parts/" + scope}>
                              Search master parts
                            </Link>
                          </p>
                        )}
                      </article>
                    );
                  })}
                </details>
              ))}
          </section>
          {selected.draft ? (
            <p>
              Customer release is blocked while a replacement draft is pending.
            </p>
          ) : selected.published ? (
            <Link
              className="button primary"
              href={"/assemblies/" + selected.id + "/"}
            >
              Open customer assembly
            </Link>
          ) : eligibleCount === 0 ? (
            <p role="status">
              Resolve at least one master part before release.
            </p>
          ) : (
            <Task
              key={selected.revision}
              title="Release customer assembly"
              op="epc"
              org={org.id}
              fixed={{
                operation: "publish",
                id: selected.id,
                revision: selected.revision,
              }}
              fields={[
                {
                  key: "releaseMode",
                  label: "Publication scope",
                  options: [
                    {
                      id: "complete",
                      name: "Require every component eligible",
                    },
                    {
                      id: "eligible",
                      name: "Release only currently eligible components",
                    },
                  ],
                },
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
      {selected && (
        <section className="workspace-panel phase-m-management" id="epc-manage">
          <h2>Manage catalogue</h2>
          <p>{selected.title}</p>
          {selected.published && !selected.archived && !selected.draft && (
            <details className="epc-danger-actions">
              <summary>Withdraw customer release</summary>
              <p>
                This removes customer access to the released assembly. It does
                not delete the master parts or the private catalogue.
              </p>
              <Task
                title="Withdraw customer assembly"
                op="epc"
                org={org.id}
                fixed={{ operation: "unpublish", id: selected.id }}
              />
            </details>
          )}
          <p>
            Archive before deleting. Permanent deletion removes only this
            assembly diagram, its component mappings and replacement draft.
            Master parts and other catalogues are preserved.
          </p>
          {selected.archived && !selected.draft && (
            <Task
              title="Restore selected catalogue"
              op="epc"
              org={org.id}
              fixed={{ operation: "restore", id: selected.id }}
            />
          )}
          {!selected.archived && !selected.draft && (
            <Task
              title="Archive selected catalogue"
              op="epc"
              org={org.id}
              fixed={{ operation: "archive", id: selected.id }}
            />
          )}
          {selected.archived && selected.deletionReady && (
            <Task
              key={selected.revision}
              title="Permanently delete catalogue"
              op="epc"
              org={org.id}
              fixed={{
                operation: "delete-archived",
                id: selected.id,
                revision: selected.revision,
              }}
              fields={[
                { key: "confirmation", label: "Type DELETE to confirm" },
              ]}
            />
          )}
          {!selected.deletionReady && (
            <p>Permanent deletion requires database migration 016.</p>
          )}
        </section>
      )}
      {selected?.draft && (
        <section className="workspace-panel">
          <h2>Manage saved replacement draft</h2>
          <p>
            Archive to keep this draft for later, or discard only the
            replacement image and mapping progress. The original assembly and
            master parts are preserved. Discard does not republish the original.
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
    </main>
  );
}
