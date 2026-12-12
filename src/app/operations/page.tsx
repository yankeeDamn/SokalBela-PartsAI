import { DirectPublication } from "@/components/pilot/DirectPublication";
import { BulkReview } from "@/components/pilot/BulkReview";
import { Media } from "@/components/pilot/Media";
import { PublishedPartPicker } from "@/components/PublishedPartPicker";
import { Capture } from "@/components/pilot/Capture";
import Link from "next/link";
import { currentUser } from "@/server/auth";
import { pool } from "@/server/db";
import { uuid } from "@/server/catalogue";
import { snapshot } from "@/server/workspace";
import { Task, Login, Logout, type Field } from "@/components/pilot/Forms";
import { Importer } from "@/components/pilot/Importer";
import {
  optionalColumns,
  requiredColumns,
} from "@/modules/digitisation/import-preflight";
import type { ReactNode } from "react";
export const dynamic = "force-dynamic";
const f = (key: string, label: string, extra: Partial<Field> = {}): Field => ({
  key,
  label,
  ...extra,
});
const choices = (...items: string[]) =>
  items.map((name) => ({ id: name, name }));
function Panel({
  title,
  children,
  open,
  id,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
  id?: string;
}) {
  return (
    <details className="workspace-panel" id={id} open={open}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
export default async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{
    org?: string;
    part?: string;
    section?: string;
    region?: string;
    marking?: string;
    assembly?: string;
  }>;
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
  const quotePart =
    p.section === "rfq" && uuid.safeParse(p.part).success ? p.part : undefined;
  const buyerRoles = ["owner", "advisor", "procurement", "fleet_manager"];
  const orgs = (
    await pool().query(
      "SELECT o.id,o.name,o.kind,o.verified,m.role FROM organizations o JOIN organization_memberships m ON m.org_id=o.id WHERE m.user_id=$1 ORDER BY o.name",
      [user.id],
    )
  ).rows;
  const buyers = orgs.filter(
    (o) => o.kind !== "supplier" && buyerRoles.includes(o.role),
  );
  const org =
    orgs.find((o) => o.id === p.org)?.id ??
    (quotePart ? buyers[0]?.id : orgs[0]?.id);
  const quoteParams = quotePart
    ? { part: quotePart, region: (p.region ?? "").slice(0, 160) }
    : undefined;
  const marking = (p.marking ?? "").slice(0, 160);
  const orgLink = (id: string) =>
    "/operations/?" +
    new URLSearchParams(
      quoteParams
        ? { ...quoteParams, org: id, section: "rfq" }
        : p.section === "capture"
          ? { org: id, section: "capture", marking }
          : p.section === "review" && p.assembly
            ? { org: id, section: "review", assembly: p.assembly }
            : { org: id },
    ) +
    (quoteParams ? "#rfq" : p.section === "capture" ? "#capture" : "");
  const assembly = uuid.safeParse(p.assembly).success ? p.assembly : undefined;
  const data = org ? await snapshot(user.id, org, assembly) : null;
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
          "SELECT id,name FROM manufacturers WHERE archived_at IS NULL ORDER BY name LIMIT 250",
        ),
        loadOptions(
          "SELECT id,name FROM categories WHERE archived_at IS NULL ORDER BY name LIMIT 250",
        ),
      ])
    : [[], []];
  const operationLink = (section: string) =>
    "/operations/?org=" + org + "&section=" + section + "#" + section;
  const stockRow =
    p.section === "stock" &&
    org === p.org &&
    supplier &&
    data &&
    ["owner", "inventory"].includes(data.role)
      ? data.listings.find(
          (r) => r.part_id === p.part && r.state === "published",
        )
      : undefined;
  const selectedPart =
    quotePart && buyers.some((b) => b.id === org)
      ? (
          await pool().query(
            "SELECT p.id,p.name,p.original_number,m.name AS manufacturer FROM parts p JOIN manufacturers m ON m.id=p.manufacturer_id WHERE p.id=$1 AND p.state='published'",
            [quotePart],
          )
        ).rows[0]
      : undefined;
  const task = (
    op: string,
    title: string,
    fields: Field[] = [],
    fixed: Record<string, string> = {},
    children?: ReactNode,
  ) => (
    <Task op={op} title={title} fields={fields} fixed={fixed} org={org}>
      {children}
    </Task>
  );
  const price = (v: unknown) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
    }).format(Number(v) / 100);
  return (
    <main id="main" className="content pilot-section management-page">
      <p className="kicker">Business operations</p>
      <h1>Parts, suppliers and orders</h1>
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
            href={orgLink(o.id)}
          >
            {o.name}
          </Link>
        ))}
      </div>
      {!org && p.section === "capture" && (
        <section className="workspace-panel">
          <h2>Set up your workshop or fleet</h2>
          <p>Create a workspace to save your identification request.</p>
          <Task
            title="Create customer workspace"
            op="organization"
            path="/api/v1/organizations"
            captureMarking={marking}
            fields={[
              f("name", "Business name"),
              f("kind", "Business type", {
                options: choices("workshop", "fleet"),
              }),
              f("region", "Service region"),
            ]}
          />
        </section>
      )}
      {quotePart && !buyers.some((b) => b.id === org) && (
        <section className="workspace-panel">
          <h2>Request a quotation</h2>
          {buyers.length ? (
            <p>Select a purchasing workspace above to continue.</p>
          ) : (
            <>
              <p>
                Use a workshop or fleet workspace with purchasing access. Your
                selected part will carry over.
              </p>
              <Task
                title="Create purchasing workspace"
                op="organization"
                path="/api/v1/organizations"
                quote={quoteParams}
                fields={[
                  f("name", "Business name"),
                  f("kind", "Business type", {
                    options: choices("workshop", "fleet"),
                  }),
                  f("region", "Service region", {
                    initial: p.region?.slice(0, 160),
                  }),
                ]}
              />
            </>
          )}
        </section>
      )}
      {data && (
        <>
          <h2>{orgs.find((o) => o.id === org)?.name}</h2>
          <p>
            {data.kind} · {data.role}
          </p>
          <nav className="management-nav" aria-label="Operations sections">
            <Link
              href={
                (data.grants.includes("admin")
                  ? "/admin/?org="
                  : supplier
                    ? "/supplier/?org="
                    : "/customer/?org=") + org
              }
            >
              Dashboard
            </Link>
            <Link href={"/foundation/?org=" + org}>Product management</Link>
            <Link href={operationLink("capture")}>Identify parts</Link>
            {admin && (
              <Link href={operationLink("administration")}>Master data</Link>
            )}
            {(admin ||
              (supplier && ["owner", "inventory"].includes(data.role))) && (
              <Link href={operationLink("imports")}>Draft imports</Link>
            )}
            <Link href={operationLink("review")}>Review queue</Link>
            <Link href={operationLink("orders")}>Orders</Link>
          </nav>
          <Panel
            title="Mobile part capture and identification"
            id="capture"
            open={p.section === "capture" || undefined}
          >
            <Capture key={org + marking} org={org} initialMarking={marking} />
          </Panel>
          <Panel
            title="Technical identification"
            id="identifications"
            open={p.section === "identifications" || undefined}
          >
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
            <Panel
              title="Supplier verification"
              id="supplier-verification"
              open={p.section === "supplier-verification" || undefined}
            >
              {task("supplier-profile", "Submit for review", [
                f("contact", "Business contact"),
                f("reference", "Evidence reference and scope of supply"),
              ])}
            </Panel>
          )}
          {supplier && ["owner", "inventory"].includes(data.role) && (
            <Panel
              title="My stock and prices"
              id="stock"
              open={p.section === "stock" || undefined}
            >
              <p>
                Select a published part. Saving an existing part updates its
                current stock and price; it does not add a duplicate listing.
              </p>
              {!orgs.find((o) => o.id === org)?.verified && (
                <p>
                  Supplier approval is required for verified discovery and
                  quotations. You can prepare genuine stock before approval.
                </p>
              )}
              {!data.listings.length && <p>No stock listings saved yet.</p>}
              {task(
                "listing",
                "Save listing",
                [
                  f("stock", "Available quantity", {
                    type: "number",
                    min: 0,
                    max: 1000000,
                  }),
                  f("price", "Unit price (₹)", {
                    type: "number",
                    min: 0,
                    max: 10000000,
                    step: 0.01,
                    hundredths: true,
                    hint: "Enter rupees, for example 1250.50.",
                  }),
                ],
                {},
                <PublishedPartPicker
                  key={org + ":listing" + (stockRow?.part_id ?? "")}
                  initial={
                    stockRow
                      ? {
                          id: stockRow.part_id,
                          name: stockRow.name,
                          original_number: stockRow.original_number,
                          manufacturer: stockRow.manufacturer,
                        }
                      : undefined
                  }
                  name="part"
                  label="Part to list"
                />,
              )}
              {data.listings.length > 0 && (
                <h3>Stock records (up to 50, stale listings first)</h3>
              )}
              {data.listings.map((r) => (
                <p key={r.id}>
                  {r.manufacturer} · {r.original_number} · {r.name} · {r.stock}{" "}
                  units · {price(r.unit_paise)} · updated{" "}
                  {new Date(r.updated_at).toISOString().slice(0, 10)}
                  {r.state === "published" ? (
                    <>
                      {" "}
                      {r.stale && <strong>Update required · </strong>}
                      <a
                        className="text-link"
                        href={
                          "/operations/?org=" +
                          org +
                          "&section=stock&part=" +
                          r.part_id +
                          "#stock"
                        }
                      >
                        Review stock for {r.original_number}
                      </a>
                    </>
                  ) : (
                    " · Not published"
                  )}
                </p>
              ))}
            </Panel>
          )}
          {!supplier &&
            ["owner", "advisor", "procurement", "fleet_manager"].includes(
              data.role,
            ) && (
              <Panel
                title="Create RFQ — request a quotation"
                id="rfq"
                open={p.section === "rfq" || undefined}
              >
                {task(
                  "rfq",
                  "Request quotation",
                  [
                    f("quantity", "Required quantity", {
                      type: "number",
                      min: 1,
                    }),
                    f("region", "Delivery region", {
                      initial: p.region?.slice(0, 160),
                    }),
                    f("deadline", "Quotation deadline", {
                      type: "date",
                      optional: true,
                    }),
                    f("requiredBy", "Preferred date", {
                      type: "date",
                      optional: true,
                    }),
                    f("requirements", "Additional requirements", {
                      optional: true,
                    }),
                  ],
                  {},
                  <PublishedPartPicker
                    key={org + (quotePart ?? "")}
                    name="part"
                    label="Part to quote"
                    initial={selectedPart}
                  />,
                )}
              </Panel>
            )}
          <Panel
            title={supplier ? "Invited RFQs" : "My RFQs and quotations"}
            id="quotations"
            open={p.section === "quotations" || undefined}
          >
            {!data.rfqs.length && <p>No RFQs for this organization yet.</p>}
            {data.rfqs.map((r) => (
              <article key={r.id}>
                <h3>{r.name}</h3>
                <p>
                  {r.quantity} units · {r.region} · {r.status} ·{" "}
                  {r.requirements}
                </p>
                {r.quote_deadline && (
                  <p>
                    Quotation deadline:{" "}
                    {new Date(r.quote_deadline).toISOString().slice(0, 10)}
                    {!r.quoting_open && " · Closed to new quotations"}
                  </p>
                )}
                {supplier &&
                  ["owner", "sales"].includes(data.role) &&
                  ["open", "quoted"].includes(r.status) &&
                  r.quoting_open &&
                  orgs.find((o) => o.id === org)?.verified &&
                  task(
                    "quote",
                    "Submit quotation",
                    [
                      f("unit", "Unit price (₹)", {
                        type: "number",
                        min: 0,
                        max: 10000000,
                        step: 0.01,
                        hundredths: true,
                      }),
                      f("quantity", "Available quantity", {
                        type: "number",
                        min: r.quantity,
                      }),
                      f("tax", "GST (%)", {
                        type: "number",
                        min: 0,
                        max: 100,
                        step: 0.01,
                        hundredths: true,
                        hint: "For 18% GST, enter 18.",
                      }),
                      f("discount", "Discount (%)", {
                        type: "number",
                        min: 0,
                        max: 100,
                        step: 0.01,
                        hundredths: true,
                        initial: "0",
                      }),
                      f("shipping", "Shipping charge (₹)", {
                        type: "number",
                        min: 0,
                        max: 10000000,
                        step: 0.01,
                        hundredths: true,
                      }),
                      f("valid", "Valid through", { type: "date" }),
                      f("days", "Delivery in days", {
                        type: "number",
                        min: 0,
                        max: 730,
                      }),
                      f("warranty", "Warranty terms"),
                      f("terms", "Payment terms"),
                    ],
                    { rfq: r.id },
                  )}
                {data.quotes
                  .filter((q) => q.rfq_id === r.id)
                  .map((q) => (
                    <div className="quote" key={q.id}>
                      <strong>
                        {q.supplier_name} · {price(q.total_paise)} total
                      </strong>
                      <p>
                        {price(q.unit_paise)} per unit · Discount{" "}
                        {q.discount_bps / 100}% · GST {q.tax_bps / 100}% ·
                        freight {price(q.shipping_paise)} · {q.delivery_days}{" "}
                        days · valid through{" "}
                        {new Date(q.valid_until).toISOString().slice(0, 10)}
                      </p>
                      <p>
                        Warranty: {q.warranty}. Payment: {q.terms}.
                      </p>
                      <p>
                        {q.requested_quantity} requested ·{" "}
                        {q.available_quantity} offered
                      </p>
                      {!q.within_validity && <p>Quotation expired</p>}
                      {!q.supplier_verified && (
                        <p>Supplier approval required</p>
                      )}
                      {!supplier &&
                        q.within_validity &&
                        q.supplier_verified &&
                        ["open", "quoted"].includes(r.status) &&
                        [
                          "owner",
                          "procurement",
                          "fleet_manager",
                          "advisor",
                        ].includes(data.role) &&
                        task("accept", "Accept quotation", [], { id: q.id })}
                    </div>
                  ))}
              </article>
            ))}
          </Panel>
          <Panel
            title="Purchase orders"
            id="orders"
            open={p.section === "orders" || undefined}
          >
            {!data.orders.length && <p>No purchase orders yet.</p>}
            {data.orders.map((o) => (
              <article key={o.id}>
                <h3>{o.part_name ?? "Purchase order"}</h3>
                <p>
                  {o.quantity != null && `${o.quantity} requested units · `}
                  {o.status}
                </p>
                <p>Order reference: {o.id}</p>
                <p>Supplier-direct payment</p>
                {(supplier
                  ? ["owner", "sales"].includes(data.role)
                  : buyerRoles.includes(data.role)) &&
                  (supplier
                    ? {
                        confirmed: ["processing"],
                        processing: ["dispatched"],
                        dispatched: ["delivered"],
                      }
                    : {
                        confirmed: ["cancelled", "disputed"],
                        processing: ["disputed"],
                        dispatched: ["disputed"],
                        delivered: ["received", "disputed"],
                      })[o.status as "confirmed"]?.map((s) => (
                    <div key={s}>
                      {task("order-status", "Mark " + s, [], {
                        id: o.id,
                        status: s,
                      })}
                    </div>
                  ))}
              </article>
            ))}
          </Panel>
          {admin && (
            <Panel
              title="Catalogue administration"
              id="administration"
              open={p.section === "administration" || undefined}
            >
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
            <Panel
              title="Catalogue drafts and imports"
              id="imports"
              open={p.section === "imports" || undefined}
            >
              <p className="management-hint">
                Process queued rows to create drafts, not published parts.
              </p>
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
                      <div key={e.row_no}>
                        <p>
                          Row {e.row_no}: {e.message}
                        </p>
                        {e.correction && (
                          <details>
                            <summary>Correct this failed row</summary>
                            {task(
                              "retry-import-row",
                              "Queue corrected row",
                              [...requiredColumns, ...optionalColumns].map(
                                (key) =>
                                  f(key, key.replaceAll("_", " "), {
                                    initial: e.correction[key] ?? "",
                                    optional: optionalColumns.includes(key),
                                  }),
                              ),
                              { id: j.id, row_no: String(e.row_no) },
                            )}
                          </details>
                        )}
                      </div>
                    ))}
                </article>
              ))}
            </Panel>
          )}
          <Panel
            title="Catalogue review queue"
            id="review"
            open={p.section === "review" || undefined}
          >
            {assembly && (
              <div className="actions flex-wrap">
                <p>
                  Showing master records imported from the selected assembly.
                </p>
                <Link
                  href={"/operations/?org=" + org + "&section=review#review"}
                >
                  Show all master records
                </Link>
                {data.grants.includes("admin") && (
                  <Link
                    href={
                      "/admin/epc/?org=" +
                      org +
                      "&assembly=" +
                      assembly +
                      "#epc-release"
                    }
                  >
                    Return to assembly publication
                  </Link>
                )}
              </div>
            )}
            <BulkReview
              org={org}
              user={user.id}
              grants={data.grants}
              rows={data.parts}
              reviewers={data.reviewers}
            />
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
                {data.grants.includes("admin") &&
                  r.owner_org === org &&
                  r.reviewer === null &&
                  ["draft", "submitted"].includes(r.state) && (
                    <DirectPublication org={org} part={r.id} />
                  )}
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
