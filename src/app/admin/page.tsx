import { AdminShell } from "@/components/admin/AdminShell";
import { OverviewRefresh } from "@/components/admin/OverviewRefresh";
import { Icon, type IconName } from "@/components/experience/Icon";
import Link from "next/link";
import { PortalEntry } from "@/components/pilot/PortalEntry";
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
      (SELECT count(*) FROM organizations WHERE kind='supplier' AND verified) AS verified_suppliers, clock_timestamp() AS updated_at`);
    const { rows: audit } = await ctx.db.query(
      "SELECT action,subject,created_at FROM audit_logs ORDER BY id DESC LIMIT 15",
    );
    return { summary, audit };
  });
  const scope = "?org=" + org.id;
  const ops = (section: string, anchor = section) =>
    "/operations/" + scope + "&from=admin&section=" + section + "#" + anchor;
  const parts = "/admin/parts/" + scope,
    makes = "/admin/manufacturers/" + scope,
    cats = "/admin/categories/" + scope,
    imports = "/catalogue/import/" + scope + "&from=admin",
    foundation = "/foundation/" + scope + "&from=admin";
  const quick: [string, IconName, string][] = [
    ["Add part", "box", parts + "&add=part#add-record"],
    ["Add category", "grid", cats + "&add=category#add-record"],
    ["Add manufacturer", "factory", makes + "&add=manufacturer#add-record"],
    ["Add brand", "tag", makes + "&add=brand#add-record"],
    ["Upload catalogue", "upload", imports],
  ];
  const metrics: [string, string, IconName, string][] = [
    [
      "Published parts",
      data.summary.published,
      "box",
      parts + "&state=published",
    ],
    ["Awaiting assignment", data.summary.submissions, "clock", ops("review")],
    [
      "Verified suppliers",
      data.summary.verified_suppliers,
      "shield",
      "/suppliers/",
    ],
    [
      "Organizations",
      data.summary.organizations,
      "people",
      foundation + "#organizations",
    ],
  ];
  const centres = [
    [
      "Electronic Parts Catalogue Studio",
      "Inspect private diagrams and link assembly components.",
      "/admin/epc/" + scope,
    ],
    ["Category Management", "Organize groups and categories.", cats],
    [
      "Manufacturer & Brand Management",
      "Manage makes, brands and vehicle models.",
      makes,
    ],
    [
      "Automotive Master Data",
      "Maintain technical attributes and vehicle variants.",
      foundation + "#master-data",
    ],
    [
      "Spare Parts Management",
      "Search records and edit eligible drafts.",
      parts,
    ],
    ["Published catalogue", "See the parts customers can find.", "/discover/"],
    [
      "Draft processing queue",
      "Process source rows and correct errors.",
      ops("imports"),
    ],
    [
      "Technical Image Library",
      "Inspect authorized product images.",
      foundation + "#technical-images",
    ],
    [
      "Technical data and rights",
      "Review annotations and export permissions.",
      "/studio/" + scope + "&from=admin",
    ],
    [
      "Commercial enquiries",
      "Review service requests and private proposals.",
      "/admin/enquiries/" + scope,
    ],
    [
      "Accounts and organizations",
      "Review business registrations and access.",
      foundation + "#super-admin",
    ],
  ];
  return (
    <AdminShell org={org.id} current="Overview">
      <header className="admin-heading">
        <div>
          <p className="kicker">Workspace overview</p>
          <h1>Super Admin portal</h1>
          <p>
            {org.name} · {user.name}
          </p>
        </div>
        <OverviewRefresh at={new Date(data.summary.updated_at).toISOString()} />
      </header>
      {session.organizations.length > 1 && (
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
        </nav>
      )}
      <section className="overview-metrics" aria-label="Platform activity">
        {metrics.map(([label, value, icon, href]) => (
          <Link key={label} prefetch={false} href={href}>
            <span>
              <Icon name={icon} size={17} />
              {label}
            </span>
            <strong>{value}</strong>
          </Link>
        ))}
      </section>
      <section className="admin-block" aria-labelledby="quick-heading">
        <h2 id="quick-heading">Quick actions</h2>
        <div className="admin-quick">
          {quick.map(([label, icon, href]) => (
            <Link key={label} href={href} prefetch={false}>
              <span className="icon-tile">
                <Icon name={icon} />
              </span>
              <strong>{label}</strong>
              <Icon name="right" size={14} />
            </Link>
          ))}
        </div>
      </section>
      <div className="overview-columns">
        <section className="admin-block">
          <h2>Pending tasks</h2>
          <Link className="queue-row" href={ops("review")}>
            <Icon name="box" />
            <span>
              <strong>Parts awaiting assignment</strong>
              <small>
                {Number(data.summary.submissions)
                  ? "Choose an independent reviewer."
                  : "The assignment queue is clear."}
              </small>
            </span>
            <b>{data.summary.submissions}</b>
          </Link>
          <Link
            className="queue-row"
            href={ops("administration", "supplier-evidence")}
          >
            <Icon name="shop" />
            <span>
              <strong>Supplier verification</strong>
              <small>
                {Number(data.summary.suppliers)
                  ? "Check the submitted business evidence."
                  : "No supplier evidence is waiting."}
              </small>
            </span>
            <b>{data.summary.suppliers}</b>
          </Link>
          <Link className="text-link" href={ops("review")}>
            Open review queue <Icon name="arrow" size={15} />
          </Link>
        </section>
        <section className="admin-block">
          <h2>Catalogue summary</h2>
          <dl className="summary-list">
            {[
              ["Total catalogue records", data.summary.parts],
              ["Active manufacturers", data.summary.manufacturers],
              ["Active brands", data.summary.brands],
              ["Active vehicle models", data.summary.models],
              ["Active categories", data.summary.categories],
              ["Registered accounts", data.summary.users],
            ].map(([label, v]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <section className="admin-block">
        <h2>Recent audit events</h2>
        {data.audit.length ? (
          <ol className="audit-list">
            {data.audit.map((e, i) => (
              <li key={i}>
                <span className="event-mark" />
                <span>
                  <strong>{String(e.action).replace(/[_.-]/g, " ")}</strong>
                  <small>{e.subject}</small>
                </span>
                <time dateTime={new Date(e.created_at).toISOString()}>
                  {new Intl.DateTimeFormat("en-GB", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "UTC",
                  }).format(new Date(e.created_at))}{" "}
                  UTC
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="inline-empty">
            No events recorded yet. Changes to catalogue records and accounts
            will appear here.
          </p>
        )}
      </section>
      <section className="admin-block">
        <h2>Management centres</h2>
        <div className="centre-links">
          {centres.map(([name, detail, href]) => (
            <Link key={name} prefetch={false} href={href}>
              <strong>{name}</strong>
              <small>{detail}</small>
            </Link>
          ))}
        </div>
      </section>
    </AdminShell>
  );
}
