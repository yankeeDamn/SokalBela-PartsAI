import Link from "next/link";
import { redirect } from "next/navigation";
import { Task } from "@/components/pilot/Forms";

import { portalSession, portalData } from "@/server/portals";

export default async function CustomerDashboard({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const session = await portalSession("customer", (await searchParams).org);
  if (!session) redirect("/login/customer/");
  const { org, organizations, user } = session;
  const scope = org ? "?org=" + org.id : "";
  const operation = (section: string) =>
    "/operations/" + scope + "&section=" + section + "#" + section;
  const activity = org
    ? await portalData("customer", user.id, org.id, async (ctx) => {
        const { rows } = await ctx.db.query(
          `SELECT (SELECT count(*) FROM identifications WHERE org_id=$1) AS identifications,
      (SELECT count(*) FROM rfqs WHERE buyer=$1 AND status IN ('open','quoted')) AS requests,
      (SELECT count(*) FROM purchase_orders WHERE buyer=$1) AS orders`,
          [ctx.org],
        );
        return rows[0];
      })
    : null;
  const canBuy =
    org &&
    ["owner", "advisor", "procurement", "fleet_manager"].includes(org.role);
  return (
    <main
      id="main"
      className="content management-page portal-page customer-journey"
    >
      <header className="portal-hero">
        <p className="kicker">Customer dashboard</p>
        <h1>{org ? org.name : "Welcome, " + user.name}</h1>
        <form className="dashboard-search" action="/discover/">
          <label htmlFor="customer-query">Search verified parts</label>
          <div>
            <input
              id="customer-query"
              name="q"
              type="search"
              placeholder="Part number, name or brand"
              maxLength={160}
            />
            <button className="button primary">Find parts</button>
          </div>
        </form>
        <div className="actions">
          <Link
            className="button secondary"
            href={org ? operation("capture") : "/discover/?camera=1#camera"}
          >
            Identify with a photo
          </Link>
          <Link className="text-link" href="/suppliers/">
            Browse verified suppliers
          </Link>
        </div>
        <nav className="epc3-tools" aria-label="Customer discovery options">
          <Link href="/discover/?camera=1#capture-upload">Upload image</Link>
          <Link href="/discover/?camera=1#capture-barcode">Scan barcode</Link>
          <Link href="/discover/">Browse parts and related assemblies</Link>
        </nav>
      </header>
      <nav className="management-nav" aria-label="Customer workspaces">
        {organizations.map((o) => (
          <Link
            key={o.id}
            href={"/customer/?org=" + o.id}
            aria-current={o.id === org?.id ? "page" : undefined}
          >
            {o.name}
          </Link>
        ))}
        <Link href={"/workspace/" + scope + "#organization"}>
          Account and invitations
        </Link>
      </nav>
      {activity ? (
        <>
          <div className="customer-section-heading">
            <h2>Purchasing activity</h2>
            {canBuy && (
              <Link className="button primary" href={operation("rfq")}>
                Request a quotation
              </Link>
            )}
          </div>
          <section className="dashboard-metrics" aria-label="Customer activity">
            {[
              [
                activity.identifications,
                "Identification requests",
                "identifications",
                "View requests",
              ],
              [
                activity.requests,
                "Open quotation requests",
                "quotations",
                "My quotations",
              ],
              [activity.orders, "Purchase orders", "orders", "Track orders"],
            ].map(([value, label, section, action]) => (
              <article key={label}>
                <p>{label}</p>
                <strong>{value}</strong>
                <Link className="text-link" href={operation(section)}>
                  {action}
                </Link>
              </article>
            ))}
          </section>
        </>
      ) : (
        <section className="workspace-panel">
          <h2>Set up your workshop or fleet</h2>
          <p>
            Create a workspace to request quotations and track orders, or accept
            an invitation from your team.
          </p>
          <Task
            title="Create customer workspace"
            op="organization"
            path="/api/v1/organizations"
            organizationHome="/customer/"
            fields={[
              { key: "name", label: "Business name" },
              {
                key: "kind",
                label: "Business type",
                options: [
                  { id: "workshop", name: "Workshop" },
                  { id: "fleet", name: "Fleet" },
                ],
              },
              { key: "region", label: "Service region" },
            ]}
          />
        </section>
      )}
    </main>
  );
}
