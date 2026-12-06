import { AdminShell } from "@/components/admin/AdminShell";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ManufacturerCentre } from "@/components/pilot/ManufacturerCentre";
import { manufacturerInventory } from "@/server/manufacturer-management";
import { portalData, portalSession } from "@/server/portals";

export const dynamic = "force-dynamic";

export default async function Manufacturers({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; add?: string }>;
}) {
  const { org: requested, add } = await searchParams;
  const session = await portalSession("admin", requested);
  if (!session?.org) redirect("/admin/");
  const { org, user } = session;
  const data = await portalData(
    "admin",
    user.id,
    org.id,
    manufacturerInventory,
  );
  return (
    <AdminShell org={org.id} current="Automotive Master Data">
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
      <ManufacturerCentre
        key={org.id + (add ?? "")}
        create={add === "brand" || add === "manufacturer" ? add : undefined}
        org={org.id}
        {...data}
      />
    </AdminShell>
  );
}
