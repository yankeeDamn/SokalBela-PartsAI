import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/server/auth";
import { asMember } from "@/server/db";
import { memberships } from "@/server/organizations";
import { ownEnquiries, services } from "@/server/commercial";
import { Login, Task } from "@/components/pilot/Forms";
export const dynamic = "force-dynamic";
export default async function Services({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const [user, p] = await Promise.all([currentUser(), searchParams]);
  const orgs = user
    ? (await memberships(user.id)).filter((o) => o.role === "owner")
    : [];
  const org = p.org === undefined ? orgs[0] : orgs.find((o) => o.id === p.org);
  if (user && p.org !== undefined && !org) notFound();
  const rows =
    org && user ? (await asMember(user.id, org.id, ownEnquiries)).rows : [];
  return (
    <main id="main" className="content management-page">
      <p className="kicker">Business services</p>
      <h1>Request a service proposal</h1>
      <p>
        Describe the scope of work to receive a private proposal in INR. Sending
        an enquiry creates no charge.
      </p>
      {org && (
        <nav className="management-nav" aria-label="Enquiry workspace">
          {orgs.map((o) => (
            <Link
              key={o.id}
              aria-current={o.id === org.id ? "page" : undefined}
              href={"?org=" + o.id}
            >
              {o.name}
            </Link>
          ))}
        </nav>
      )}
      {Object.entries(services).map(([key, service]) => (
        <section className="workspace-panel" key={key}>
          <h2>{service.name}</h2>
          <p>{service.detail}</p>
          {org &&
            !rows.some((r) => r.service === key && r.status !== "closed") && (
              <Task
                title="Request proposal"
                op="request-service"
                org={org.id}
                fixed={{ service: key }}
                fields={[{ key: "brief", label: "Scope of work" }]}
              />
            )}
        </section>
      ))}
      {!user ? (
        <section className="workspace-panel">
          <h2>Sign in to send an enquiry</h2>
          <Login />
        </section>
      ) : !org ? (
        <p>
          Business owners can request proposals.{" "}
          <Link href="/workspace/">Open workspace settings</Link>
        </p>
      ) : (
        <section className="workspace-panel">
          <h2>Enquiries for {org.name}</h2>
          {!rows.length && <p>No enquiries yet.</p>}
          {rows.map((r) => (
            <article key={r.id}>
              <h3>
                {services[r.service as keyof typeof services].name} · {r.status}
              </h3>
              <p>{r.brief}</p>
              {r.fee_inr !== null && (
                <p>
                  Proposed fee ₹{r.fee_inr} · {r.proposal}
                </p>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
