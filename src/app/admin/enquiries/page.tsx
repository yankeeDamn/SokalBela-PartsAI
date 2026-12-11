import Link from "next/link";
import { AdminNavigation } from "@/components/pilot/AdminNavigation";
import { PortalEntry } from "@/components/pilot/PortalEntry";
import { Task } from "@/components/pilot/Forms";
import { services } from "@/server/commercial";
import { portalSession, portalData } from "@/server/portals";
export const dynamic = "force-dynamic";
export default async function Enquiries({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; status?: string; page?: string }>;
}) {
  const p = await searchParams;
  const session = await portalSession("admin", p.org);
  if (!session?.org)
    return (
      <PortalEntry
        admin
        title="Commercial enquiries"
        signedIn={Boolean(session)}
      />
    );
  const { user, org } = session;
  const status = ["requested", "quoted", "closed"].includes(p.status ?? "")
    ? p.status!
    : "requested";
  const page = Math.min(10000, Math.max(1, parseInt(p.page ?? "1", 10) || 1));
  const data = await portalData(
    "admin",
    user.id,
    org.id,
    async (ctx) =>
      (
        await ctx.db.query(
          "SELECT e.id,e.service,e.brief,e.status,e.fee_inr,e.proposal,o.name FROM service_enquiries e JOIN organizations o ON o.id=e.org_id WHERE e.status=$1 ORDER BY e.updated_at DESC,e.id LIMIT 26 OFFSET $2",
          [status, (page - 1) * 25],
        )
      ).rows,
  );
  const link = (status: string, page: number) =>
    "?" + new URLSearchParams({ org: org.id, status, page: String(page) });
  return (
    <main id="main" className="content management-page phase-m-admin">
      <Link href={"/admin/?org=" + org.id}>Super Admin portal</Link>
      <h1>Commercial enquiries</h1>
      <AdminNavigation org={org.id} active="enquiries" />
      <p>
        Review incoming requests, send a proposal, or close a resolved enquiry.
      </p>
      <nav className="management-nav" aria-label="Enquiry status">
        {["requested", "quoted", "closed"].map((s) => (
          <Link
            key={s}
            href={link(s, 1)}
            aria-current={s === status ? "page" : undefined}
          >
            {s}
          </Link>
        ))}
      </nav>
      {!data.length && <p>No {status} enquiries on this page.</p>}
      {data.slice(0, 25).map((r) => (
        <article className="workspace-panel" key={r.id}>
          <h2>{r.name}</h2>
          <h3>{services[r.service as keyof typeof services].name}</h3>
          <p>{r.brief}</p>
          {r.status === "requested" && (
            <Task
              title="Send proposal"
              op="quote-service"
              org={org.id}
              fixed={{ id: r.id }}
              fields={[
                { key: "fee", label: "Proposed fee (INR)" },
                { key: "proposal", label: "Deliverables and terms" },
              ]}
            />
          )}
          {r.fee_inr !== null && (
            <p>
              Proposed fee ₹{r.fee_inr} · {r.proposal}
            </p>
          )}
          {r.status !== "closed" && (
            <Task
              title="Close enquiry"
              op="close-service"
              org={org.id}
              fixed={{ id: r.id }}
            />
          )}
        </article>
      ))}
      <nav className="actions" aria-label="Enquiry pages">
        {page > 1 && <Link href={link(status, page - 1)}>Previous page</Link>}
        {data.length > 25 && (
          <Link href={link(status, page + 1)}>Next page</Link>
        )}
      </nav>
    </main>
  );
}
