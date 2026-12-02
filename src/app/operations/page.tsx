import { Media } from "@/components/pilot/Media";
import Link from "next/link";
import { currentUser } from "@/server/auth";
import { pool } from "@/server/db";
import { snapshot } from "@/server/workspace";
import { Task, Login, Logout, type Field } from "@/components/pilot/Forms";
import { Importer } from "@/components/pilot/Importer";
import type { ReactNode } from "react";
export const dynamic = "force-dynamic";
const f = (key: string, label: string, extra: Partial<Field> = {}): Field => ({
  key,
  label,
  ...extra,
});
const choices = (...items: string[]) =>
  items.map((name) => ({ id: name, name }));
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="workspace-panel">
      <summary>{title}</summary>
      {children}
    </details>
  );
}
export default async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; part?: string }>;
}) {
  const user = await currentUser();
  if (!user)
    return (
      <main id="main" className="content document">
        <p className="kicker">Business operations</p>
        <h1>Access your workspace</h1>
        <Login />
      </main>
    );
  const p = await searchParams;
  const orgs = (
    await pool().query(
      "SELECT o.id,o.name FROM organizations o JOIN organization_memberships m ON m.org_id=o.id WHERE m.user_id=$1 ORDER BY o.name",
      [user.id],
    )
  ).rows;
  const org = orgs.find((o) => o.id === p.org)?.id ?? orgs[0]?.id;
  const data = org ? await snapshot(user.id, org) : null;
  const owner = data?.role === "owner",
    supplier = data?.kind === "supplier",
    admin = data?.grants.some((g) => ["catalogue", "admin"].includes(g)),
    verifier = data?.grants.some((g) => ["verifier", "admin"].includes(g));
  const loadOptions = async (sql: string) =>
    (await pool().query(sql)).rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
    }));
  const [makes, cats] = data
    ? await Promise.all([
        loadOptions(
          "SELECT id,name FROM manufacturers ORDER BY name LIMIT 250",
        ),
        loadOptions("SELECT id,name FROM categories ORDER BY name LIMIT 250"),
      ])
    : [[], []];
  const part = f("part", "Published catalogue ID", { initial: p.part });
  const task = (
    op: string,
    title: string,
    fields: Field[] = [],
    fixed: Record<string, string> = {},
  ) => <Task op={op} title={title} fields={fields} fixed={fixed} org={org} />;
  const price = (v: unknown) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
    }).format(Number(v) / 100);
  return (
    <main id="main" className="content pilot-section">
      <p className="kicker">Business operations</p>
      <h1>Catalogue and sourcing</h1>
      <div className="actions">
        <Link className="text-link" href="/discover/">
          Search published parts
        </Link>
        <Link className="text-link" href="/workspace/">
          Account and organizations
        </Link>
        <Logout />
      </div>
      <small>Your membership ID: {user.id}</small>
      <div className="filters">
        {orgs.map((o) => (
          <Link
            key={o.id}
            className="button secondary"
            aria-current={o.id === org ? "page" : undefined}
            href={"/operations/?org=" + o.id}
          >
            {o.name}
          </Link>
        ))}
      </div>
      {data && (
        <>
          <h2>{orgs.find((o) => o.id === org)?.name}</h2>
          <p>
            {data.kind} · {data.role}
          </p>
          <Panel title="Technical identification">
            {task("identify", "Request identification", [
              f("markings", "Part markings, dimensions or assembly reference"),
            ])}
            {data.identifications.map((r) => (
              <p key={r.id}>
                {r.markings} · {r.id}
              </p>
            ))}
          </Panel>
          {supplier && owner && (
            <Panel title="Supplier verification">
              {task("supplier-profile", "Submit for review", [
                f("contact", "Business contact"),
                f("reference", "Evidence reference and scope of supply"),
              ])}
            </Panel>
          )}
          {supplier && ["owner", "inventory"].includes(data.role) && (
            <Panel title="My stock and prices">
              {task("listing", "Save listing", [
                part,
                f("stock", "Available quantity", { type: "number", min: 0 }),
                f("price", "Unit price in paise (₹1 = 100 paise)", {
                  type: "number",
                  min: 0,
                }),
              ])}
              {data.listings.map((r) => (
                <p key={r.id}>
                  {r.name} · {r.stock} units · {price(r.unit_paise)} · updated{" "}
                  {new Date(r.updated_at).toISOString().slice(0, 10)}
                </p>
              ))}
            </Panel>
          )}
          {admin && (
            <Panel title="Catalogue administration">
              {task("manufacturer", "Add manufacturer", [
                f("name", "Manufacturer name"),
              ])}
              {task("category", "Add category", [f("name", "Category name")])}
              {task("vehicle", "Add vehicle model", [
                f("manufacturer", "Manufacturer", { options: makes }),
                f("name", "Model name"),
              ])}
              {data.suppliers.map((s) => (
                <article key={s.id}>
                  <strong>{s.name}</strong>
                  <p>
                    {s.reference} · {s.contact}
                  </p>
                  {task("approve-supplier", "Verify supplier evidence", [], {
                    id: s.id,
                  })}
                </article>
              ))}
            </Panel>
          )}
          {(admin ||
            (supplier && ["owner", "inventory"].includes(data.role))) && (
            <Panel title="Catalogue drafts and imports">
              {task("draft", "Save draft", [
                f("manufacturer", "Manufacturer", { options: makes }),
                f("category", "Category", { options: cats }),
                f("name", "Product name"),
                f("number", "Original part number"),
                f("aliases", "Search aliases", { optional: true }),
                f("source", "Source document, owner and page"),
                f("permission", "Display permission reference"),
              ])}
              <Importer org={org} />
              {data.jobs.map((j) => (
                <article key={j.id}>
                  <p>
                    {j.id} · {j.pending} pending · {j.drafts} drafts ·{" "}
                    {j.errors} errors
                  </p>
                  {Number(j.pending) > 0 &&
                    task("process-import", "Process next 20 rows", [], {
                      id: j.id,
                    })}
                  {data.errors
                    .filter((e) => e.job_id === j.id)
                    .map((e) => (
                      <p key={e.row_no}>
                        Row {e.row_no}: {e.message}
                      </p>
                    ))}
                </article>
              ))}
            </Panel>
          )}
          <Panel title="Catalogue review queue">
            {!data.parts.length && <p>No drafts or reviews available.</p>}
            {data.parts.map((r) => (
              <article key={r.id}>
                <h3>
                  {r.name} · {r.original_number}
                </h3>
                <p>
                  {r.state} · {r.source} · {r.permission}
                </p>
                {r.contributor === user.id &&
                  ["draft", "needs_correction"].includes(r.state) && (
                    <Media org={org} part={r.id} />
                  )}
                {data.media
                  .filter((m) => m.part_id === r.id)
                  .map((m) => (
                    <div key={m.id}>
                      <a
                        className="text-link"
                        href={"/api/media/" + m.id + "?org=" + org}
                      >
                        {m.view_type} · {m.attribution}
                      </a>
                      <p>{m.licence}</p>
                      {verifier &&
                        r.reviewer === user.id &&
                        !m.approved_at &&
                        r.state === "under_review" &&
                        task(
                          "approve-media",
                          "Approve image rights and content",
                          [],
                          { id: m.id },
                        )}
                    </div>
                  ))}
                {r.contributor === user.id &&
                  ["draft", "needs_correction"].includes(r.state) &&
                  task("review", "Submit for review", [], {
                    id: r.id,
                    step: "submitted",
                  })}
                {admin &&
                  r.state === "submitted" &&
                  task(
                    "review",
                    "Assign reviewer",
                    [
                      f("reviewer", "Independent reviewer", {
                        options: data.reviewers
                          .filter((u) => u.id !== r.contributor)
                          .map((u) => ({ id: u.id, name: u.name })),
                      }),
                    ],
                    { id: r.id, step: "under_review" },
                  )}
                {verifier &&
                  r.reviewer === user.id &&
                  r.state === "under_review" &&
                  task(
                    "review",
                    "Record decision",
                    [
                      f("step", "Identity and display rights", {
                        options: choices(
                          "verified",
                          "needs_correction",
                          "rejected",
                        ),
                      }),
                      f("evidence", "Decision evidence"),
                    ],
                    { id: r.id },
                  )}
                {admin &&
                  r.state === "verified" &&
                  task("review", "Publish identity", [], {
                    id: r.id,
                    step: "published",
                  })}
              </article>
            ))}
          </Panel>
          {data.grants.includes("admin") && (
            <Panel title="Operational audit">
              {data.audit.map((r, i) => (
                <p key={i}>
                  {r.action} · {r.subject} ·{" "}
                  {new Date(r.created_at).toISOString()}
                </p>
              ))}
            </Panel>
          )}
        </>
      )}
    </main>
  );
}
