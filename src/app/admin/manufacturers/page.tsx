import Link from "next/link";
import { AdminNavigation } from "@/components/pilot/AdminNavigation";
import { redirect } from "next/navigation";
import { ManufacturerCentre } from "@/components/pilot/ManufacturerCentre";
import { manufacturerInventory } from "@/server/manufacturer-management";
import { portalData, portalSession } from "@/server/portals";

export const dynamic = "force-dynamic";

export default async function Manufacturers({
  searchParams,
}: {
  searchParams: Promise<{ org?: string }>;
}) {
  const session = await portalSession("admin", (await searchParams).org);
  if (!session?.org) redirect("/admin/");
  const { org, user } = session;
  const data = await portalData(
    "admin",
    user.id,
    org.id,
    manufacturerInventory,
  );
  return (
    <main
      id="main"
      className="content management-page portal-page phase-m-admin"
    >
      <header className="portal-hero">
        <p className="kicker">Automotive master database</p>
        <h1>Manufacturer &amp; Brand Management</h1>
        <p>
          Manage manufacturers, associated brands and vehicle models without
          losing historical catalogue references.
        </p>
        <div className="actions">
          <Link className="button secondary" href={"/admin/?org=" + org.id}>
            Back to Super Admin
          </Link>
          <Link
            className="button secondary"
            href={"/catalogue/import/?org=" + org.id}
          >
            Import a catalogue
          </Link>
        </div>
      </header>
      <AdminNavigation org={org.id} active="manufacturers" />
      <ManufacturerCentre org={org.id} {...data} />
    </main>
  );
}
