import { AdminShell } from "@/components/admin/AdminShell";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CategoryCentre } from "@/components/pilot/CategoryCentre";
import { categoryInventory } from "@/server/category-management";
import { portalData, portalSession } from "@/server/portals";

export const dynamic = "force-dynamic";

export default async function Categories({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; add?: string }>;
}) {
  const { org: requested, add } = await searchParams;
  const session = await portalSession("admin", requested);
  if (!session?.org) redirect("/admin/");
  const { org, user } = session;
  const categories = await portalData(
    "admin",
    user.id,
    org.id,
    categoryInventory,
  );
  return (
    <AdminShell org={org.id} current="Automotive Master Data">
      <header className="portal-hero">
        <p className="kicker">Automotive master database</p>
        <h1>Category Management</h1>
        <p>
          Organize component groups, edit names and descriptions, and safely
          retire unused categories without deleting catalogue records.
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
      <CategoryCentre
        showCreate={add === "category"}
        org={org.id}
        categories={categories}
      />
    </AdminShell>
  );
}
