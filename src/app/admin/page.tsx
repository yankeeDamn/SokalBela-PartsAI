import Link from "next/link";
import { PortalEntry, PortalLinks } from "@/components/pilot/PortalEntry";
import { portalData, portalSession } from "@/server/portals";
export const dynamic = "force-dynamic";
export default async function AdminPortal({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const requested = (await searchParams).org;
  const session = await portalSession("admin", requested);
  if (!session?.org)
    return (
      <PortalEntry
        admin
        title="Super Admin sign-in"
        destination={requested ? undefined : "/dashboard/?portal=admin"}
        signedIn={Boolean(session)}
      />
    );
  const { user, org } = session;
  const data = await portalData("admin", user.id, org.id, async (ctx) => {
    const {
      rows: [summary],
    } = await ctx.db.query(`SELECT
      (SELECT count(*) FROM parts WHERE state='submitted') AS submissions,
      (SELECT count(*) FROM organizations o JOIN supplier_evidence e ON e.org_id=o.id WHERE NOT o.verified) AS suppliers,
      (SELECT count(*) FROM parts WHERE state='published') AS published,
      (SELECT count(*) FROM manufacturers WHERE archived_at IS NULL) AS manufacturers,
      (SELECT count(*) FROM brands WHERE archived_at IS NULL) AS brands,
      (SELECT count(*) FROM vehicle_models WHERE archived_at IS NULL) AS models,
      (SELECT count(*) FROM categories WHERE archived_at IS NULL) AS categories,
      (SELECT count(*) FROM parts) AS parts,
      (SELECT count(*) FROM users) AS users,
      (SELECT count(*) FROM organizations) AS organizations,
      (SELECT count(*) FROM organizations WHERE kind='supplier' AND verified) AS verified_suppliers`);
    const { rows: audit } = await ctx.db.query(
      "SELECT action,subject,created_at FROM audit_logs ORDER BY id DESC LIMIT 15",
    );
    return { summary, audit };
  });
  const scope = "?org=" + org.id;
  return (
    <main className="content management-page portal-page" id="main">
      <header className="portal-hero">
        <p className="kicker">Platform administration</p>
        <h1>Super Admin portal</h1>
        <p>
          Signed in as {user.name} · Active workspace {org.name}
        </p>
        <div className="actions">
          <Link
            className="button primary"
            href={"/operations/" + scope + "&section=review#review"}
          >
            Open review queue
          </Link>
          <Link
            className="button secondary"
            href={"/catalogue/import/" + scope}
          >
            Upload catalogue
          </Link>
        </div>
      </header>
      <nav className="management-nav" aria-label="Administration workspaces">
        {session.organizations.map((o) => (
          <Link
            key={o.id}
            href={"/admin/?org=" + o.id}
            aria-current={o.id === org.id ? "page" : undefined}
          >
            {o.name}
          </Link>
        ))}
        <Link href={"/workspace/" + scope}>Workspace settings</Link>
      </nav>
      <section className="dashboard-metrics" aria-label="Platform activity">
        {[
          [data.summary.submissions, "Parts awaiting assignment"],
          [data.summary.suppliers, "Suppliers awaiting verification"],
          [data.summary.published, "Published parts"],
          [data.summary.manufacturers, "Active manufacturers"],
          [data.summary.brands, "Active brands"],
          [data.summary.models, "Active vehicle models"],
          [data.summary.categories, "Active categories"],
          [data.summary.parts, "Total catalogue records"],
          [data.summary.users, "Registered accounts"],
          [data.summary.organizations, "Organizations"],
          [data.summary.verified_suppliers, "Verified suppliers"],
        ].map(([value, label]) => (
          <article key={label}>
            <p>{label}</p>
            <strong>{value}</strong>
          </article>
        ))}
      </section>
      <h2>Master database</h2>
      <PortalLinks
        links={[
          {
            name: "Category Management",
            href: "/admin/categories/" + scope,
            detail: "Add, group, edit, search and safely archive categories.",
          },
          {
            name: "Manufacturer & Brand Management",
            href: "/admin/manufacturers/" + scope,
            detail:
              "Manage manufacturers, brands, vehicle models and variants.",
          },
          {
            name: "Automotive Master Data",
            href: "/foundation/" + scope + "#master-data",
            detail: "Manage brands, variants and technical attributes.",
          },
          {
            name: "Electronic Parts Catalogue Studio",
            href: "/admin/epc/" + scope,
            detail: "Import and inspect private interactive assembly diagrams.",
          },
          {
            name: "Technical Image Library",
            href: "/foundation/" + scope + "#technical-images",
            detail: "Manage authorized product photos and technical images.",
          },
          {
            name: "Spare Parts Management",
            href: "/admin/parts/" + scope,
            detail:
              "Create drafts, search records and review technical evidence.",
          },
          {
            name: "Published catalogue",
            href: "/discover/",
            detail:
              "Check the public catalogue and its verified product details.",
          },
          {
            name: "Draft processing queue",
            href: "/operations/" + scope + "&section=imports#imports",
            detail: "Process source rows and correct failed imports.",
          },
        ]}
      />
      <h2>Administration</h2>
      <PortalLinks
        links={[
          {
            name: "Commercial enquiries",
            href: "/admin/enquiries/" + scope,
            detail:
              "Review requests and send private service proposals in INR.",
          },
          {
            name: "Accounts and organizations",
            href: "/foundation/" + scope + "#super-admin",
            detail: "Review business registrations and manage account access.",
          },
          {
            name: "Supplier verification",
            href:
              "/operations/" + scope + "&section=administration#administration",
            detail: "Check evidence and verify eligible businesses.",
          },
          {
            name: "Catalogue review",
            href: "/operations/" + scope + "&section=review#review",
            detail: "Assign reviewers and publish approved identities.",
          },
          {
            name: "Import a catalogue",
            href: "/catalogue/import/" + scope,
            detail: "Review source rows before creating drafts.",
          },
          {
            name: "Technical data and rights",
            href: "/studio/" + scope,
            detail: "Review annotations and export permissions.",
          },
        ]}
      />
      <section className="workspace-panel">
        <h2>Recent audit events</h2>
        {!data.audit.length && <p>No events recorded yet.</p>}
        {data.audit.map((row, i) => (
          <p key={i}>
            {row.action} · {row.subject} ·{" "}
            {new Date(row.created_at).toISOString()}
          </p>
        ))}
      </section>
    </main>
  );
}
