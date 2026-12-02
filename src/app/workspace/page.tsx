import Link from "next/link";
import { currentUser } from "@/server/auth";
import { asMember } from "@/server/db";
import { memberships, invitations } from "@/server/organizations";
import { Login, Task } from "@/components/pilot/Forms";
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
        <Login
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
          published: String(counts.published),
          requests: String(counts.requests),
          orders: String(counts.orders),
        };
      })
    : null;
  const suffix = selected ? "?org=" + selected.id : "";
  const links = [
    {
      name: "Catalogue & sourcing",
      href: "/operations/" + suffix,
      desc: "Parts, suppliers, RFQs and orders",
    },
    {
      name: "Automotive data centre",
      href: "/foundation/" + suffix,
      desc: "Master data, digitisation and technical images",
    },
    {
      name: "Data Studio",
      href: "/studio/" + suffix,
      desc: "Annotation, review and datasets",
    },
    ...(summary?.admin
      ? [
          {
            name: "Super Admin",
            href: "/foundation/" + suffix + "#super-admin",
            desc: "Platform accounts and organizations",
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
        <p className="kicker">Member workspace</p>
        <div className="dashboard-heading">
          <h1>{u.name.trim()}’s workspace</h1>
          {summary?.admin && <span className="role-chip">Super Admin</span>}
        </div>
        <p className="muted">
          Manage automotive data and sourcing from one workspace.
        </p>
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
        <h2>Management centres</h2>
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
        <details className="workspace-panel">
          <summary>Create an organization</summary>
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
