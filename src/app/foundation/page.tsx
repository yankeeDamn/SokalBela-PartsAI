import Link from "next/link";
import { currentUser } from "@/server/auth";
import { asMember } from "@/server/db";
import { memberships } from "@/server/organizations";
import { foundationSnapshot } from "@/server/foundation";
import { Task, type Field } from "@/components/pilot/Forms";
import { Digitise } from "@/components/pilot/Digitise";
import { BulkDigitise } from "@/components/pilot/BulkDigitise";

export const dynamic = "force-dynamic";

export default async function FoundationCentre({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const user = await currentUser();
  const requested = (await searchParams).org;
  const all = user ? await memberships(user.id) : [];
  const active = all.find((o) => o.id === requested) ?? all[0];
  if (!user || !active)
    return (
      <main id="main" className="content document">
        <h1>Automotive data centre</h1>
        <Link href="/workspace/">Sign in and select an organization</Link>
      </main>
    );
  const data = await asMember(user.id, active.id, foundationSnapshot);
  const task = (
    op: string,
    title: string,
    fields: Field[],
    fixed: Record<string, string> = {},
  ) => (
    <Task op={op} title={title} fields={fields} fixed={fixed} org={active.id} />
  );
  const field = (key: string, label: string): Field => ({ key, label });
  const choices = (...names: string[]) =>
    names.map((name) => ({ id: name, name }));
  const operationLink = (section: string) =>
    "/operations/?org=" + active.id + "&section=" + section + "#" + section;
  const contributor =
    data.catalogue ||
    (active.kind === "supplier" &&
      ["owner", "inventory"].includes(active.role));
  return (
    <main id="main" className="content management-page phase-m-admin">
      <header className="portal-hero">
        <p className="kicker">Foundation centres</p>
        <h1>Automotive data centre</h1>
        <p>
          {active.name} · {active.role}
        </p>
        <p>
          Choose a tool below to manage existing catalogue data and evidence.
        </p>
      </header>
      <nav className="actions" aria-label="Organization selection">
        {all.map((org) => (
          <Link key={org.id} href={"/foundation/?org=" + org.id}>
            {org.name}
          </Link>
        ))}
      </nav>
      <div className="actions">
        <Link
          className="button secondary"
          href={"/operations/?org=" + active.id}
        >
          Existing catalogue and sourcing
        </Link>
        <Link className="button secondary" href={"/studio/?org=" + active.id}>
          Data Studio
        </Link>
      </div>
      <nav className="management-nav" aria-label="Data centre sections">
        <Link href={"/workspace/?org=" + active.id}>Workspace overview</Link>
        <a href="#master-data">Master data</a>
        {contributor && (
          <Link href={"/catalogue/import/?org=" + active.id}>
            Upload catalogue
          </Link>
        )}
        {contributor && <a href="#bulk-import">Bulk PDF import</a>}
        <a href="#technical-images">Technical images</a>
        {data.admin && <a href="#super-admin">Super Admin</a>}
      </nav>
      <section id="master-data" className="workspace-panel">
        <h2>Automotive Master Data</h2>
        <p className="management-hint">
          Register manufacturers and categories before importing parts.
        </p>
        {data.admin && (
          <Link
            className="button primary"
            href={"/admin/categories/?org=" + active.id}
          >
            Category Management
          </Link>
        )}
        {data.admin && (
          <Link
            className="button primary"
            href={"/admin/manufacturers/?org=" + active.id}
          >
            Manufacturer &amp; Brand Management
          </Link>
        )}
        {data.catalogue && (
          <Link
            className="button secondary"
            href={operationLink("administration")}
          >
            Manage manufacturers and categories
          </Link>
        )}
        {data.catalogue && (
          <>
            {task("brand", "Add brand", [
              field("name", "Brand name"),
              {
                key: "manufacturer",
                label: "Manufacturer",
                options: data.manufacturers.map((m) => ({
                  id: m.id,
                  name: m.name,
                })),
              },
            ])}
            {task("variant", "Add Indian vehicle variant", [
              {
                key: "model",
                label: "Vehicle model",
                options: data.models.map((m) => ({
                  id: m.id,
                  name: m.manufacturer + " · " + m.name,
                })),
              },
              field("name", "Variant name"),
              field("source", "Authorized source reference"),
            ])}
            {task("attribute", "Add category attribute", [
              {
                key: "category",
                label: "Category",
                options: data.categories.map((c) => ({
                  id: c.id,
                  name: c.name,
                })),
              },
              field("name", "Attribute name"),
              field("unit", "Measurement unit"),
            ])}
          </>
        )}
        {data.brands.map((r) => (
          <p key={r.id}>
            {r.name} · {r.manufacturer}
          </p>
        ))}
        {data.variants.map((r) => (
          <p key={r.id}>
            {r.model} · {r.name}
            {data.catalogue && " · " + r.source}
          </p>
        ))}
        {data.attributes.map((r) => (
          <p key={r.id}>
            {r.category} · {r.name} ({r.unit})
          </p>
        ))}
        {contributor &&
          task("add-claim", "Save evidence claim", [
            field("part", "Your draft part ID"),
            {
              key: "kind",
              label: "Claim type",
              options: choices(
                "oem",
                "compatibility",
                "alternative",
                "specification",
              ),
            },
            field("label", "Label"),
            field("value", "Verified source value"),
            field("source", "Private source reference"),
            field("public_source", "Authorized public citation"),
            { ...field("vehicle", "Vehicle model ID"), optional: true },
            { ...field("alternative", "Alternative part ID"), optional: true },
          ])}
        {data.claims.map((r) => (
          <article key={r.id}>
            <strong>
              {r.name} · {r.label}: {r.value}
            </strong>
            <p>
              {r.kind} · {r.approved_at ? "Approved" : "Pending review"}
            </p>
            <p>{r.public_source}</p>
            {data.verifier &&
              !r.approved_at &&
              ["under_review", "verified", "published"].includes(r.state) &&
              r.reviewer === user.id &&
              r.contributor !== user.id &&
              task("approve-claim", "Approve evidence claim", [], { id: r.id })}
          </article>
        ))}
      </section>
      {contributor && (
        <section id="upload-guide" className="workspace-panel dashboard-guide">
          <h2>Upload a catalogue</h2>
          <p>
            Choose the format you have. Original files must be authorized for
            the intended use.
          </p>
          <div className="dashboard-quick">
            <a href="#bulk-import">
              <strong>PDF price list</strong>
              <span>Extract several pages and check rows.</span>
            </a>
            <a href="#digitisation">
              <strong>Scanned page or image</strong>
              <span>Read markings and correct OCR text.</span>
            </a>
            <Link href={operationLink("imports")}>
              <strong>Excel or CSV</strong>
              <span>Map columns and queue draft records.</span>
            </Link>
          </div>
          <ol>
            <li>Choose the manufacturer and category.</li>
            <li>Extract and review the original part numbers and names.</li>
            <li>Confirm display permissions and queue the draft rows.</li>
            <li>
              <Link href={operationLink("imports")}>
                Process the draft batch
              </Link>
              , then{" "}
              <Link href={operationLink("review")}>submit for review</Link>.
            </li>
          </ol>
          <p>
            Nothing is published automatically. Private price data stays
            private.
          </p>
        </section>
      )}
      {contributor && (
        <section id="digitisation" className="workspace-panel">
          <h2>Catalogue Digitisation Studio</h2>
          <Digitise
            org={active.id}
            manufacturers={data.manufacturers.map((m) => String(m.name))}
            categories={data.categories.map((c) => String(c.name))}
          />
          <Link className="button secondary" href={operationLink("imports")}>
            Open existing CSV / Excel import and draft queue
          </Link>
        </section>
      )}
      {contributor && (
        <section id="bulk-import" className="workspace-panel">
          <h2>Bulk PDF catalogue import</h2>
          <BulkDigitise
            org={active.id}
            manufacturers={data.manufacturers.map((m) => String(m.name))}
            categories={data.categories.map((c) => String(c.name))}
          />
          <Link className="button secondary" href={operationLink("imports")}>
            Open draft processing queue
          </Link>
        </section>
      )}
      <section id="technical-images" className="workspace-panel">
        <h2>Technical Image Library</h2>
        <p>Only authorized evidence is eligible for independent approval.</p>
        <h3>Photo requests and recent decisions</h3>
        {data.photoChanges.map((c) => (
          <article key={c.id}>
            <h4>
              {c.operation} · {c.original_number} · {c.name}
            </h4>
            <p>
              {c.reason} · {new Date(c.requested_at).toISOString().slice(0, 10)}{" "}
              · {c.decision ?? "Awaiting independent review"}
            </p>
            <a href={"/api/media/" + c.media_id + "?org=" + active.id}>
              Inspect original · {c.attribution} · {c.licence}
            </a>
            {c.replacement && (
              <p>
                <a href={"/api/media/" + c.replacement + "?org=" + active.id}>
                  Inspect replacement · {c.new_source} · {c.new_rights}
                </a>{" "}
                {c.quality_warning}
              </p>
            )}
            {!c.decision &&
              data.verifier &&
              c.reviewer === user.id &&
              c.requester !== user.id && (
                <>
                  <p>
                    Check part identity, clarity and display rights before
                    approving. This affects every catalogue using this master.
                  </p>
                  {task("decide-photo", "Approve " + c.operation, [], {
                    id: c.id,
                    decision: "approve",
                  })}
                  {task("decide-photo", "Reject " + c.operation, [], {
                    id: c.id,
                    decision: "reject",
                  })}
                </>
              )}
          </article>
        ))}
        <h3>Image evidence</h3>
        {data.media.map((r) => (
          <article key={r.id}>
            <Link href={"/api/media/" + r.id + "?org=" + active.id}>
              {r.original_number} · {r.name} · {r.view_type} ·{" "}
              {r.quality_warning}
            </Link>
            <p>
              {r.attribution} · {r.licence}
            </p>
            <p>
              {r.approved_at ? "Approved" : "Pending"} · Dataset rights:{" "}
              {r.dataset_rights ? "Yes" : "No"} ·{" "}
              {new Date(r.created_at).toISOString().slice(0, 10)}
            </p>
            {data.verifier &&
              !r.approved_at &&
              ["under_review", "verified", "published"].includes(r.state) &&
              r.reviewer === user.id &&
              r.contributor !== user.id &&
              task("approve-media", "Approve image rights", [], { id: r.id })}
          </article>
        ))}
        {data.media.length === 0 && (
          <p className="management-hint">
            No images yet. Open a catalogue draft to attach evidence.
          </p>
        )}
        <Link className="button secondary" href={operationLink("review")}>
          Upload images on editable catalogue drafts
        </Link>
      </section>
      {data.admin && (
        <section id="super-admin" className="workspace-panel">
          <h2>Super Admin Control Centre</h2>
          <Link href={"/admin/?org=" + active.id}>Open Super Admin portal</Link>
          <p>Administrator accounts are protected from suspension here.</p>
          {data.users.map((r) => (
            <article key={r.id}>
              <strong>{r.name}</strong>
              <p>
                {r.suspended ? "Suspended" : "Active"} · {r.id}
              </p>
              {!r.protected &&
                r.id !== user.id &&
                task(
                  "account-status",
                  r.suspended ? "Restore account" : "Suspend account",
                  [field("reason", "Reason for audit record")],
                  { id: r.id, status: r.suspended ? "restore" : "suspend" },
                )}
            </article>
          ))}
          <h3>Organizations</h3>
          {data.organizations.map((r) => (
            <p key={r.id}>
              {r.name} · {r.kind} · {r.region} ·{" "}
              {r.verified ? "Verified" : "Unverified"}
            </p>
          ))}
          <Link href={"/studio/?org=" + active.id}>
            Platform metrics and dataset review
          </Link>
        </section>
      )}
    </main>
  );
}
