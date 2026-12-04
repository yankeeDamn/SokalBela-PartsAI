import Link from "next/link";
import { currentUser } from "@/server/auth";
import { asMember } from "@/server/db";
import { memberships, invitations } from "@/server/organizations";
import { Login, Task } from "@/components/pilot/Forms";
import { LoginPortals } from "@/components/pilot/PortalEntry";
export const dynamic = "force-dynamic";
export default async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; mode?: string }>;
}) {
  const [u, p] = await Promise.all([currentUser(), searchParams]);
  const register = p.mode === "register";
  if (!u)
    return (
      <main id="main" className="content document">
        <h1>Access your workspace</h1>
        <p>For workshops, suppliers and fleet owners.</p>
        <LoginPortals />
        <Login
          destination="/dashboard/"
          key={register ? "register" : "signin"}
          initialRegister={register}
        />
      </main>
    );
  const [orgs, inv] = await Promise.all([memberships(u.id), invitations(u.id)]);
  const selected = orgs.find((o) => o.id === p.org) ?? orgs[0];
  const summary = selected
    ? await asMember(u.id, selected.id, async (ctx) => {
        const result = await ctx.db.query(
          "SELECT (SELECT count(*) FROM parts WHERE state='published') AS published,(SELECT count(*) FROM identifications WHERE org_id=$1) AS requests,(SELECT count(*) FROM purchase_orders WHERE buyer=$1 OR supplier=$1) AS orders",
          [selected.id],
        );
        const counts = result.rows[0];
        return {
          admin: ctx.grants.includes("admin"),
          catalogue: ctx.grants.some((g) => ["admin", "catalogue"].includes(g)),
          reviewer: ctx.grants.some((g) =>
            ["admin", "catalogue", "verifier"].includes(g),
          ),
          published: String(counts.published),
          requests: String(counts.requests),
          orders: String(counts.orders),
        };
      })
    : null;
  const suffix = selected ? "?org=" + selected.id : "";
  const supplier = selected?.kind === "supplier";
  const contributor =
    summary?.catalogue ||
    (supplier && ["owner", "inventory"].includes(selected?.role ?? ""));
  const buyer =
    selected &&
    !supplier &&
    ["owner", "advisor", "procurement", "fleet_manager"].includes(
      selected.role,
    );
  const operation = (section: string) =>
    "/operations/" + suffix + "&section=" + section + "#" + section;
  const importLink = "/catalogue/import/" + suffix;
  const links = [
    ...(selected?.role === "owner"
      ? [
          {
            name: "Business services",
            href: "/services/" + suffix,
            desc: "Request and track private service proposals.",
          },
        ]
      : []),
    ...(supplier
      ? [
          {
            name: "Supplier portal",
            href: "/supplier/" + suffix,
            desc: "Verification, stock, enquiries and sales orders",
          },
        ]
      : []),
    {
      name: "Parts & orders",
      href: "/operations/" + suffix,
      desc: "Identification, quotations and orders",
    },
    {
      name: "Product management",
      href: "/foundation/" + suffix,
      desc: "Manufacturers, catalogues and product images",
    },
    {
      name: "Data & annotation",
      href: "/studio/" + suffix,
      desc: "Review labels and prepare AI datasets",
    },
    ...(summary?.admin
      ? [
          {
            name: "Super Admin",
            href: "/admin/" + suffix,
            desc: "Platform accounts and organizations",
          },
        ]
      : []),
  ];
  const quickActions = [
    {
      name: "Find spare parts",
      href: "/discover/",
      desc: "Search by part number, name or brand",
      mark: "01",
    },
    {
      name: "Find suppliers",
      href: "/suppliers/",
      desc: "Browse verified businesses",
      mark: "02",
    },
    ...(selected
      ? [
          {
            name: "Identify a part",
            href: operation("capture"),
            desc: "Use your camera or read a label",
            mark: "03",
          },
        ]
      : []),
    ...(buyer
      ? [
          {
            name: "Request quotation",
            href: operation("rfq"),
            desc: "Ask suppliers for prices",
            mark: "04",
          },
        ]
      : []),
    ...(supplier && selected?.role === "owner"
      ? [
          {
            name: "Verify my business",
            href: operation("supplier-verification"),
            desc: "Submit business details for review",
            mark: "05",
          },
        ]
      : []),
    ...(supplier && ["owner", "inventory"].includes(selected?.role ?? "")
      ? [
          {
            name: "Manage stock",
            href: operation("stock"),
            desc: "Update stock and private prices",
            mark: "06",
          },
        ]
      : []),
    ...(supplier
      ? [
          {
            name: "Customer enquiries",
            href: operation("quotations"),
            desc: "View requests and quotations",
            mark: "07",
          },
        ]
      : []),
    ...(contributor
      ? [
          {
            name: "Upload catalogue",
            href: importLink,
            desc: "Import PDF, Excel or CSV",
            mark: "08",
          },
        ]
      : []),
    ...(contributor || summary?.reviewer
      ? [
          {
            name: "Review parts",
            href: operation("review"),
            desc: "Check drafts and evidence",
            mark: "09",
          },
        ]
      : []),
    ...(selected
      ? [
          {
            name: "My orders",
            href: operation("orders"),
            desc: "Track purchases or sales",
            mark: "10",
          },
        ]
      : []),
  ];
  const options = (values: string[]) =>
    values.map((name) => ({ id: name, name }));
  return (
    <main className="content dashboard-shell" id="main">
      <aside className="dashboard-side">
        <p className="kicker">Workspace</p>
        <nav aria-label="Workspace navigation">
          <Link href={"/workspace/" + suffix} aria-current="page">
            Overview
          </Link>
          {links.map((link) => (
            <Link key={link.name} href={link.href}>
              {link.name}
            </Link>
          ))}
          <Link href="#profile">Profile</Link>
          <Link href="#organization">Organization settings</Link>
        </nav>
      </aside>
      <div className="dashboard-main">
        <p className="kicker">Your business dashboard</p>
        <div className="dashboard-heading">
          <h1>Welcome, {u.name.trim()}</h1>
          {summary?.admin && <span className="role-chip">Super Admin</span>}
        </div>
        <p className="muted">
          {selected
            ? selected.name + " · " + selected.kind
            : "Create a business workspace to get started."}
        </p>
        <section className="dashboard-welcome" aria-labelledby="quick-start">
          <h2 id="quick-start">What would you like to do?</h2>
          <form className="dashboard-search" action="/discover/">
            <label htmlFor="dashboard-query">Search verified parts</label>
            <div>
              <input
                id="dashboard-query"
                name="q"
                type="search"
                maxLength={160}
                placeholder="Part number, name or brand"
              />
              <button className="button primary">Search</button>
            </div>
          </form>
          <div className="dashboard-quick">
            {quickActions.map((action) => (
              <Link key={action.name} href={action.href}>
                <span className="quick-mark" aria-hidden="true">
                  {action.mark}
                </span>
                <strong>{action.name}</strong>
                <span>{action.desc}</span>
              </Link>
            ))}
          </div>
        </section>
        <section className="workspace-panel dashboard-guide">
          <h2>Getting started</h2>
          {!selected ? (
            <p>
              1. <Link href="#create-business">Create your business</Link> or
              accept an invitation. Then choose a task above.
            </p>
          ) : contributor ? (
            <ol>
              <li>
                Choose a manufacturer and{" "}
                <Link href={importLink}>upload an authorized catalogue</Link>.
              </li>
              <li>
                Check extracted records and{" "}
                <Link href={operation("imports")}>process draft rows</Link>.
              </li>
              <li>Submit for independent review before publication.</li>
            </ol>
          ) : supplier ? (
            <ol>
              <li>Ask your business owner to submit verification evidence.</li>
              <li>
                Find published parts and maintain your stock if authorized.
              </li>
              <li>Respond to customer enquiries if authorized.</li>
            </ol>
          ) : (
            <ol>
              <li>
                <Link href="/discover/">Find a part</Link> by number or name.
              </li>
              <li>Check the technical evidence and verified suppliers.</li>
              <li>Ask your authorized purchasing member to request a quote.</li>
            </ol>
          )}
        </section>
        <h2>Business overview</h2>
        <section className="dashboard-metrics" aria-label="Workspace metrics">
          {[
            ["Organizations", orgs.length],
            ["Published parts", summary?.published ?? 0],
            ["Identification requests", summary?.requests ?? 0],
            ["Purchase orders", summary?.orders ?? 0],
          ].map(([label, value]) => (
            <article key={label}>
              <p>{label}</p>
              <strong>{String(value)}</strong>
            </article>
          ))}
        </section>
        <h2>More tools</h2>
        <div className="dashboard-modules">
          {links.map((link) => (
            <Link key={link.name} href={link.href}>
              <strong>{link.name}</strong>
              <span>{link.desc}</span>
              <span aria-hidden="true">Open →</span>
            </Link>
          ))}
        </div>
        <section id="profile" className="workspace-panel">
          <h2>Profile</h2>
          <p>Name: {u.name}</p>
          <p>Membership ID: {u.id}</p>
          {summary?.admin && <p>Platform role: Super Admin</p>}
        </section>
        <section id="organization" className="workspace-panel">
          <h2>Organization settings</h2>
          <nav className="actions" aria-label="Organization selection">
            {orgs.map((o) => (
              <Link
                className="button secondary"
                key={o.id}
                href={"?org=" + o.id}
                aria-current={selected?.id === o.id ? "page" : undefined}
              >
                {o.name}
              </Link>
            ))}
          </nav>
          {selected && (
            <p>
              {selected.name} · {selected.role}
            </p>
          )}
        </section>
        {selected?.role === "owner" && (
          <details className="workspace-panel">
            <summary>Invite a member</summary>
            <Task
              title="Send invitation"
              op="invite"
              path="/api/v1/invitations"
              org={selected.id}
              fields={[
                { key: "user", label: "Registered membership ID" },
                {
                  key: "role",
                  label: "Role",
                  options: options([
                    "org_admin",
                    "advisor",
                    "mechanic",
                    "fleet_manager",
                    "procurement",
                    "staff",
                    "readonly",
                    "annotator",
                    "manufacturer_rep",
                    ...(selected.kind === "supplier"
                      ? ["sales", "inventory"]
                      : []),
                  ]),
                },
              ]}
            />
          </details>
        )}
        {inv.map((i) => (
          <Task
            key={i.id}
            title={"Accept invitation to " + i.name}
            op="organization"
            path="/api/v1/invitations/accept"
            fixed={{ id: i.id }}
          />
        ))}
        <details
          className="workspace-panel"
          id="create-business"
          open={!selected || undefined}
        >
          <summary>Create a business workspace</summary>
          <Task
            title="Create organization"
            op="organization"
            path="/api/v1/organizations"
            fields={[
              { key: "name", label: "Business name" },
              {
                key: "kind",
                label: "Type",
                options: options(["workshop", "fleet", "supplier"]),
              },
              { key: "region", label: "Service region" },
            ]}
          />
        </details>
      </div>
    </main>
  );
}
