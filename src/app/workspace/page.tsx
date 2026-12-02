import Link from "next/link";
import { currentUser } from "@/server/auth";
import { memberships, invitations } from "@/server/organizations";
import { Login, Logout, Task } from "@/components/pilot/Forms";
export const dynamic = "force-dynamic";
export default async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const u = await currentUser();
  if (!u)
    return (
      <main id="main" className="content document">
        <h1>Access your workspace</h1>
        <Login />
      </main>
    );
  const [orgs, inv, p] = await Promise.all([
    memberships(u.id),
    invitations(u.id),
    searchParams,
  ]);
  const selected = orgs.find((o) => o.id === p.org) ?? orgs[0];
  const options = (values: string[]) =>
    values.map((name) => ({ id: name, name }));
  return (
    <main className="content document" id="main">
      <p className="kicker">Member workspace</p>
      <h1>{u.name}’s workspace</h1>
      <Logout />
      <Link
        className="text-link"
        href={"/studio/" + (selected ? "?org=" + selected.id : "")}
      >
        Data studio
      </Link>
      <Link
        className="text-link"
        href={"/operations/" + (selected ? "?org=" + selected.id : "")}
      >
        Open catalogue and sourcing
      </Link>
      <p>Membership ID: {u.id}</p>
      <nav className="actions">
        {orgs.map((o) => (
          <Link className="button secondary" key={o.id} href={"?org=" + o.id}>
            {o.name}
          </Link>
        ))}
      </nav>
      {selected && (
        <h2>
          {selected.name} · {selected.role}
        </h2>
      )}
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
    </main>
  );
}
