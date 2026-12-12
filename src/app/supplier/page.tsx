import Link from "next/link";
import { PortalEntry, PortalLinks } from "@/components/pilot/PortalEntry";
import { canImport, portalData, portalSession } from "@/server/portals";
export const dynamic = "force-dynamic";

export default async function SupplierPortal({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const requested = (await searchParams).org;
  const session = await portalSession("supplier", requested);
  if (!session?.org)
    return (
      <PortalEntry
        title="Supplier portal"
        supplier
        destination={requested ? undefined : "/dashboard/?portal=supplier"}
        signedIn={Boolean(session)}
      />
    );
  const { user, org, organizations } = session;
  const result = await portalData("supplier", user.id, org.id, async (ctx) => {
    const {
      rows: [summary],
    } = await ctx.db.query(
      `SELECT o.verified, EXISTS(SELECT 1 FROM supplier_evidence WHERE org_id=o.id) AS submitted,
      (SELECT count(*) FROM listings WHERE supplier=o.id) AS listings,
      (SELECT count(*) FROM listings l JOIN parts p ON p.id=l.part_id WHERE l.supplier=o.id AND p.state='published' AND l.updated_at<now()-interval '7 days') AS stale,
      (SELECT count(*) FROM invitations i JOIN rfqs r ON i.rfq_id=r.id WHERE i.supplier=o.id AND r.status IN ('open','quoted') AND (r.quote_deadline IS NULL OR r.quote_deadline>=current_date)) AS enquiries,
      (SELECT count(*) FROM purchase_orders WHERE supplier=o.id) AS orders
      FROM organizations o WHERE o.id=$1`,
      [ctx.org],
    );
    return { summary, contributor: canImport(ctx), role: ctx.role };
  });
  const { summary, contributor, role } = result;
  const section = (id: string) =>
    "/operations/?org=" + org.id + "&section=" + id + "#" + id;
  return (
    <main id="main" className="content management-page portal-page">
      <header className="portal-hero">
        <p className="kicker">Supplier portal</p>
        <h1>{org.name}</h1>
        <p>
          {org.region} · {role}
        </p>
        <div className="actions">
          {["owner", "inventory"].includes(role) && (
            <Link className="button primary" href={section("stock")}>
              Update stock
            </Link>
          )}
          <Link className="button secondary" href={section("quotations")}>
            Open quotation requests
          </Link>
        </div>
      </header>
      <nav aria-label="Supplier workspaces" className="management-nav">
        {organizations.map((o) => (
          <Link
            key={o.id}
            aria-current={o.id === org.id ? "page" : undefined}
            href={"/supplier/?org=" + o.id}
          >
            {o.name}
          </Link>
        ))}
        <Link href={"/workspace/?org=" + org.id}>Account settings</Link>
      </nav>
      <section className="workspace-panel">
        <h2>Business verification</h2>
        <p>
          {summary.verified
            ? "Verified supplier"
            : summary.submitted
              ? "Evidence submitted for review"
              : "Business evidence needed"}
        </p>
        {!summary.verified && (
          <p>
            Stock can be prepared before approval, but unverified suppliers are
            excluded from verified supplier discovery and quotation eligibility.
            Submit genuine business evidence for review.
          </p>
        )}
        {role === "owner" && (
          <Link href={section("supplier-verification")}>
            {summary.submitted
              ? "Update verification details"
              : "Submit verification details"}
          </Link>
        )}
      </section>
      <section aria-label="Supplier activity" className="dashboard-metrics">
        {[
          [summary.listings, "Stock listings", "stock"],
          [summary.enquiries, "Open invitations", "quotations"],
          [summary.orders, "Sales orders", "orders"],
        ].map(([value, label, target]) => (
          <article key={label}>
            <p>
              {target !== "stock" || ["owner", "inventory"].includes(role) ? (
                <Link
                  href={section(target)}
                  aria-label={"View " + label.toLowerCase()}
                >
                  {label}
                </Link>
              ) : (
                label
              )}
            </p>
            <strong>{value}</strong>
          </article>
        ))}
      </section>
      {Number(summary.stale) > 0 && ["owner", "inventory"].includes(role) && (
        <section className="workspace-panel">
          <h2>Stock updates needed ({summary.stale})</h2>
          <p>
            These listings are over seven days old. Check physical quantities
            and current prices before saving.
          </p>
          <Link className="button secondary" href={section("stock")}>
            Review stale listings
          </Link>
        </section>
      )}
      {Number(summary.listings) === 0 && (
        <section className="workspace-panel">
          <h2>No stock listings yet</h2>
          <p>
            Choose a published part, then enter its actual available quantity
            and unit price. A verified profile alone does not indicate stock.
          </p>
          {["owner", "inventory"].includes(role) && (
            <Link className="button primary" href={section("stock")}>
              Add genuine stock
            </Link>
          )}
        </section>
      )}
      <h2>Supplier tasks</h2>
      <PortalLinks
        links={[
          ...(["owner", "inventory"].includes(role)
            ? [
                {
                  name: "Manage stock and prices",
                  href: section("stock"),
                  detail: "Update availability for published parts.",
                },
              ]
            : []),
          ...(contributor
            ? [
                {
                  name: "Import a catalogue",
                  href: "/catalogue/import/?org=" + org.id,
                  detail: "Prepare draft records from an authorized file.",
                },
              ]
            : []),
          {
            name: ["owner", "sales"].includes(role)
              ? "Respond to quotation requests"
              : "View quotation requests",
            href: section("quotations"),
            detail: "See requests sent to this business.",
          },
          {
            name: "Sales orders",
            href: section("orders"),
            detail: "Track orders and delivery status.",
          },
        ]}
      />
    </main>
  );
}
