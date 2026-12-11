import Link from "next/link";
import { AdminNavigation } from "@/components/pilot/AdminNavigation";
import { redirect } from "next/navigation";
import { PartEditor } from "@/components/pilot/PartEditor";
import { Media } from "@/components/pilot/Media";
import { Task } from "@/components/pilot/Forms";
import { BulkPublication } from "@/components/pilot/BulkPublication";
import { DirectPublication } from "@/components/pilot/DirectPublication";
import { partsInventory, partStates } from "@/server/parts-management";
import { portalData, portalSession } from "@/server/portals";

export const dynamic = "force-dynamic";

export default async function PartsCentre({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const p = await searchParams;
  const session = await portalSession(
    "admin",
    typeof p.org === "string" ? p.org : undefined,
  );
  if (!session?.org) redirect("/admin/");
  const { org, user } = session;
  const data = await portalData("admin", user.id, org.id, (ctx) =>
    partsInventory(ctx, p),
  );
  const { filters, selected } = data;
  const scope = "?org=" + org.id;
  const href = (page: number, part = "") =>
    "/admin/parts/?" +
    new URLSearchParams({
      org: org.id,
      ...filters,
      page: String(page),
      part,
    });
  const ownDraft =
    selected !== undefined &&
    selected.owner_org === org.id &&
    selected.contributor === user.id &&
    selected.state === "draft";
  const canUpload =
    selected !== undefined &&
    selected.owner_org === org.id &&
    ((selected.contributor === user.id &&
      ["draft", "needs_correction"].includes(selected.state)) ||
      (["verified", "published"].includes(selected.state) &&
        selected.reviewer &&
        selected.reviewer !== selected.contributor &&
        selected.reviewer !== user.id)) &&
    [
      "owner",
      "inventory",
      "annotator",
      "manufacturer_rep",
      "org_admin",
    ].includes(org.role);
  return (
    <main
      id="main"
      className="content management-page portal-page phase-m-admin"
    >
      <header className="portal-hero">
        <p className="kicker">Automotive master database</p>
        <h1>Spare Parts Management</h1>
        <p>Find, create and review genuine spare parts in one workspace.</p>
        <div className="actions">
          <Link className="button secondary" href={"/admin/" + scope}>
            Back to Super Admin
          </Link>
          <Link className="button primary" href={"/catalogue/import/" + scope}>
            Import catalogue
          </Link>
          <Link
            className="button secondary"
            href={"/operations/" + scope + "&section=review#review"}
          >
            Review queue
          </Link>
        </div>
      </header>
      <AdminNavigation org={org.id} active="parts" />
      <section className="dashboard-metrics" aria-label="Catalogue summary">
        {[
          ["All parts", data.counts.reduce((sum, c) => sum + c.n, 0)],
          ["Drafts", data.counts.find((c) => c.state === "draft")?.n ?? 0],
          [
            "Awaiting review",
            data.counts
              .filter((c) => ["submitted", "under_review"].includes(c.state))
              .reduce((sum, c) => sum + c.n, 0),
          ],
          [
            "Published",
            data.counts.find((c) => c.state === "published")?.n ?? 0,
          ],
        ].map(([label, count]) => (
          <article key={label}>
            <p>{label}</p>
            <strong>{count}</strong>
          </article>
        ))}
      </section>
      {data.unreviewedPublished > 0 && (
        <section className="workspace-panel">
          <h2>Published identities without independent review</h2>
          <p>
            {data.unreviewedPublished} published records do not have an
            independent reviewer recorded. Direct Super Admin publication is not
            independent verification of identity, fitment or images.
          </p>
          <Link
            className="button secondary"
            href={
              "/admin/parts/" + scope + "&state=published&review=not_recorded"
            }
          >
            Review these published identities
          </Link>
        </section>
      )}
      <nav className="phase-m-steps" aria-label="Part management steps">
        <a href="#find-parts">Find existing parts</a>
        <a href="#add-part">Create a draft</a>
        {selected && <a href="#selected-part">Review selected part</a>}
        <Link href={"/operations/" + scope + "&section=review#review"}>
          Review queue
        </Link>
      </nav>
      <details className="workspace-panel" id="add-part">
        <summary>Add spare part</summary>
        <p>
          Search for the exact part number first to avoid duplicate records.
        </p>
        {data.manufacturers.length && data.categories.length ? (
          <PartEditor
            org={org.id}
            manufacturers={data.manufacturers}
            categories={data.categories}
          />
        ) : (
          <p>
            <Link href={"/admin/manufacturers/" + scope}>
              Register a manufacturer
            </Link>{" "}
            and{" "}
            <Link href={"/admin/categories/" + scope}>an active category</Link>{" "}
            before adding parts.
          </p>
        )}
      </details>
      {selected && (
        <section className="workspace-panel" id="selected-part">
          <h2>{selected.name}</h2>
          <p>
            {selected.original_number} · {selected.manufacturer} ·{" "}
            {selected.category} · {selected.state.replaceAll("_", " ")}
          </p>
          <Link href={href(filters.page)}>Close part details</Link>
          {selected.state === "published" && (
            <p>
              {selected.reviewer && selected.reviewer !== selected.contributor
                ? "Independent identity review recorded"
                : "Independent identity review not recorded"}
            </p>
          )}
          <p>Source: {selected.source}</p>
          <p>Display permission: {selected.permission}</p>
          <p>Aliases: {selected.aliases || "None"}</p>
          <h3>Technical specifications (source data)</h3>
          {Object.entries(selected.specifications).map(([name, value]) => (
            <p key={name}>
              {name}: {value}
            </p>
          ))}
          {!Object.keys(selected.specifications).length && (
            <p>No specifications recorded.</p>
          )}
          {ownDraft && !selected.linked ? (
            <details>
              <summary>Edit unsubmitted draft</summary>
              <PartEditor
                key={JSON.stringify(selected)}
                org={org.id}
                manufacturers={data.manufacturers}
                categories={data.categories}
                draft={selected}
              />
            </details>
          ) : (
            <p>
              Direct edits are limited to your own unsubmitted drafts without
              linked evidence. Reviewed identities remain protected.
            </p>
          )}
          <h3>Technical images</h3>
          {data.media.map((m) => (
            <p key={m.id}>
              <a href={"/api/media/" + m.id + scope}>{m.view_type}</a> ·{" "}
              {m.attribution} · {m.approved ? "Approved" : "Pending review"}
            </p>
          ))}
          {!data.media.length && <p>No images recorded.</p>}
          {canUpload && (
            <details>
              <summary>Upload authorized image</summary>
              <Media org={org.id} part={selected.id} />
            </details>
          )}
          <h3>Evidence claims</h3>
          {data.claims.map((c) => (
            <p key={c.id}>
              {c.kind} · {c.label}: {c.value} ·{" "}
              {c.approved ? "Approved" : "Pending review"}
            </p>
          ))}
          {!data.claims.length && <p>No claims recorded.</p>}
          {ownDraft && (
            <Task
              title="Submit for independent review"
              op="review"
              org={org.id}
              fixed={{ id: selected.id, step: "submitted" }}
            />
          )}
          {selected.owner_org === org.id &&
            selected.reviewer === null &&
            ["draft", "submitted"].includes(selected.state) && (
              <DirectPublication org={org.id} part={selected.id} />
            )}
          <div className="actions">
            <Link
              className="button secondary"
              href={"/foundation/" + scope + "#master-data"}
            >
              Manage technical evidence
            </Link>
            {selected.state === "published" && (
              <Link href={"/discover/" + selected.id + "/"}>Public page</Link>
            )}
          </div>
        </section>
      )}
      <section className="workspace-panel" id="find-parts">
        <h2>Find spare parts</h2>
        <form className="task" action="/admin/parts/">
          <input type="hidden" name="org" value={org.id} />
          <label>
            Search by part number or name
            <input
              name="q"
              defaultValue={filters.q}
              type="search"
              maxLength={160}
            />
          </label>
          <label>
            Manufacturer filter
            <select name="manufacturer" defaultValue={filters.manufacturer}>
              <option value="">All manufacturers</option>
              {data.manufacturers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Category filter
            <select name="category" defaultValue={filters.category}>
              <option value="">All categories</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Verification status
            <select name="state" defaultValue={filters.state}>
              <option value="">All statuses</option>
              {partStates.map((state) => (
                <option key={state} value={state}>
                  {state.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label>
            Published identity review
            <select name="review" defaultValue={filters.review}>
              <option value="">Any review status</option>
              <option value="independent">Independent review recorded</option>
              <option value="not_recorded">
                Independent review not recorded
              </option>
            </select>
          </label>
          <button className="button primary">Apply filters</button>
          <Link href={"/admin/parts/" + scope}>Clear filters</Link>
        </form>
        <p>{data.total} matching records</p>
        <BulkPublication
          key={JSON.stringify(filters)}
          org={org.id}
          candidates={data.records
            .filter(
              (part) =>
                part.owner_org === org.id &&
                part.reviewer === null &&
                ["draft", "submitted"].includes(part.state),
            )
            .map(({ id, name, original_number, source }) => ({
              id,
              name,
              original_number,
              source,
            }))}
        />
        {!data.records.length && <p>No parts match these filters.</p>}
        {data.records.map((part) => (
          <article key={part.id}>
            <h3>{part.name}</h3>
            <p>
              {part.original_number} · {part.manufacturer} · {part.category} ·{" "}
              {part.state.replaceAll("_", " ")}
            </p>
            {part.state === "published" && (
              <p>
                {part.independently_reviewed
                  ? "Independent identity review recorded"
                  : "Independent identity review not recorded"}
              </p>
            )}
            <Link
              className="button secondary"
              href={href(filters.page, part.id) + "#selected-part"}
            >
              Open part details
            </Link>
          </article>
        ))}
        {data.total > 30 && (
          <nav className="actions" aria-label="Catalogue pages">
            {filters.page > 0 && (
              <Link href={href(filters.page - 1)}>Previous</Link>
            )}
            <span>
              Page {filters.page + 1} of {Math.ceil(data.total / 30)}
            </span>
            {(filters.page + 1) * 30 < data.total && (
              <Link href={href(filters.page + 1)}>Next</Link>
            )}
          </nav>
        )}
      </section>
    </main>
  );
}
