import Link from "next/link";
import { AdminNavigation } from "@/components/pilot/AdminNavigation";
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
    } = await ctx.db.query(
      `SELECT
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
      (SELECT count(*) FROM organizations WHERE kind='supplier' AND verified) AS verified_suppliers,
      (SELECT count(*) FROM epc_assemblies WHERE org_id=$1 AND archived_at IS NULL) AS assemblies,
      (SELECT count(*) FROM epc_assemblies WHERE org_id=$1 AND archived_at IS NULL AND published_at IS NOT NULL) AS released_assemblies`,
      [ctx.org],
    );
    const { rows: audit } = await ctx.db.query(
      "SELECT action,subject,created_at FROM audit_logs ORDER BY id DESC LIMIT 15",
    );
    return { summary, audit };
  });
  const scope = "?org=" + org.id;
  const epc = "/admin/epc/" + scope;
  const review = "/operations/" + scope + "&section=review#review";
  const next =
    Number(data.summary.submissions) > 0
      ? {
          title: "Review submitted catalogue parts",
          detail: "Assign and verify pending part records before publication.",
          href: review,
          action: "Review submitted parts",
        }
      : Number(data.summary.assemblies) === 0
        ? {
            title: "Create your first interactive assembly",
            detail: "Start with an authorized manufacturer diagram or PDF.",
            href: epc + "&step=build#epc-build",
            action: "Start diagram builder",
          }
        : {
            title: "Check catalogue publication readiness",
            detail:
              "Open an assembly to review its markers, master matches and display rights.",
            href: epc,
            action: "Open catalogue studio",
          };
  return (
    <main
      className="content management-page portal-page phase-m-admin"
      id="main"
    >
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
      <AdminNavigation org={org.id} active="overview" />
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
      <h2>Quick actions</h2>
      <PortalLinks
        links={[
          {
            name: "Manage spare parts",
            href: "/admin/parts/" + scope,
            detail: "Find, edit and review existing master records.",
          },
          {
            name: "Open assembly library",
            href: epc + "#epc-library",
            detail: "Review saved interactive diagrams and release status.",
          },
          {
            name: "Build interactive diagram",
            href: epc + "&step=build#epc-build",
            detail: "Use a source PDF or image and a component list.",
          },
          {
            name: "Import mapped JSON package",
            href: epc + "&step=import#epc-import",
            detail: "Open the existing structured assembly import.",
          },
        ]}
      />
      <h2>Catalogue overview</h2>
      <section className="dashboard-metrics" aria-label="Platform activity">
        {[
          [data.summary.parts, "Total catalogue records"],
          [data.summary.published, "Published parts"],
          [data.summary.assemblies, "Active workspace assemblies"],
          [data.summary.released_assemblies, "Released workspace assemblies"],
          [data.summary.submissions, "Parts awaiting assignment"],
          [data.summary.suppliers, "Suppliers awaiting verification"],
          [data.summary.manufacturers, "Active manufacturers"],
          [data.summary.brands, "Active brands"],
          [data.summary.models, "Active vehicle models"],
          [data.summary.categories, "Active categories"],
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
            href: "/admin/images/" + scope,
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
