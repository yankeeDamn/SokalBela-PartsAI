import Link from "next/link";
import { redirect } from "next/navigation";
import { Task } from "@/components/pilot/Forms";
import { PortalLinks } from "@/components/pilot/PortalEntry";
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
    <main id="main" className="content management-page portal-page">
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
          <h2>Purchasing activity</h2>
          <section className="dashboard-metrics" aria-label="Customer activity">
            {[
              [activity.identifications, "Identification requests"],
              [activity.requests, "Open quotation requests"],
              [activity.orders, "Purchase orders"],
            ].map(([value, label]) => (
              <article key={label}>
                <p>{label}</p>
                <strong>{value}</strong>
              </article>
            ))}
          </section>
          <PortalLinks
            links={[
              ...(canBuy
                ? [
                    {
                      name: "Request a quotation",
                      href: operation("rfq"),
                      detail:
                        "Choose a published part and enter the quantity and delivery region.",
                    },
                  ]
                : []),
              {
                name: "My quotations",
                href: operation("quotations"),
                detail: "Review supplier replies to your requests.",
              },
              {
                name: "Track orders",
                href: operation("orders"),
                detail: "Follow your purchases from confirmation to receipt.",
              },
            ]}
          />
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
