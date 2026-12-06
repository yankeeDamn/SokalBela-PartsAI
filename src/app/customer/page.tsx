import Link from "next/link";
import { redirect } from "next/navigation";
import { CaptureLinks } from "@/components/experience/CaptureLinks";
import { Icon } from "@/components/experience/Icon";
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
              placeholder="Part number or name"
              maxLength={160}
            />
            <button className="button primary">Find parts</button>
          </div>
        </form>
        <CaptureLinks
          workspace={Boolean(org)}
          params={org ? { org: org.id } : {}}
        />
        <div className="actions">
          {canBuy && (
            <Link className="button primary" href={operation("rfq")}>
              <Icon name="order" size={17} />
              Request a quotation
            </Link>
          )}
          <Link className="text-link" href="/suppliers/">
            Browse verified suppliers
          </Link>
          <Link className="text-link" href="/discover/">
            Browse parts and related assemblies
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
          <div className="customer-section-heading">
            <h2>Purchasing activity</h2>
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
                <Icon
                  name={
                    section === "orders"
                      ? "box"
                      : section === "quotations"
                        ? "order"
                        : "camera"
                  }
                />
                <p>{label}</p>
                <strong>{value}</strong>
                {Number(value) === 0 && (
                  <small>
                    {section === "orders"
                      ? "Accepted quotes appear here."
                      : section === "quotations"
                        ? "Send a request to receive supplier quotes."
                        : "Submit a marking to start identification."}
                  </small>
                )}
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
