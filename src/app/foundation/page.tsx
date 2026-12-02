import Link from "next/link";
import { currentUser } from "@/server/auth";
import { asMember } from "@/server/db";
import { memberships } from "@/server/organizations";
import { foundationSnapshot } from "@/server/foundation";
import { Task, type Field } from "@/components/pilot/Forms";
import { Digitise } from "@/components/pilot/Digitise";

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
  const contributor =
    data.catalogue ||
    (active.kind === "supplier" &&
      ["owner", "inventory"].includes(active.role));
  return (
    <main id="main" className="content document">
      <p className="kicker">Foundation centres</p>
      <h1>Automotive data centre</h1>
      <p>
        {active.name} · {active.role}
      </p>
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
      <section className="workspace-panel">
        <h2>Automotive Master Data</h2>
        {data.catalogue && (
          <>
            {task("brand", "Add brand", [
              field("name", "Brand name"),
              field("manufacturer", "Manufacturer ID"),
            ])}
            {task("variant", "Add Indian vehicle variant", [
              {
                key: "model",
                label: "Vehicle model",
                options: data.models.map((m) => ({ id: m.id, name: m.name })),
              },
              field("name", "Variant name"),
              field("source", "Authorized source reference"),
            ])}
            {task("attribute", "Add category attribute", [
              field("category", "Category ID"),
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
              r.state === "under_review" &&
              r.reviewer === user.id &&
              r.contributor !== user.id &&
              task("approve-claim", "Approve evidence claim", [], { id: r.id })}
          </article>
        ))}
      </section>
      {contributor && (
        <section className="workspace-panel">
          <h2>Catalogue Digitisation Studio</h2>
          <Digitise org={active.id} />
          <Link href={"/operations/?org=" + active.id}>
            Open existing CSV / Excel import and draft queue
          </Link>
        </section>
      )}
      <section className="workspace-panel">
        <h2>Technical Image Library</h2>
        <p>Only authorized evidence is eligible for independent approval.</p>
        {data.media.map((r) => (
          <article key={r.id}>
            <Link href={"/api/media/" + r.id + "?org=" + active.id}>
              {r.name} · {r.view_type}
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
              r.state === "under_review" &&
              r.reviewer === user.id &&
              r.contributor !== user.id &&
              task("approve-media", "Approve image rights", [], { id: r.id })}
          </article>
        ))}
        <Link href={"/operations/?org=" + active.id}>
          Upload images on editable catalogue drafts
        </Link>
      </section>
      {data.admin && (
        <section id="super-admin" className="workspace-panel">
          <h2>Super Admin Control Centre</h2>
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
