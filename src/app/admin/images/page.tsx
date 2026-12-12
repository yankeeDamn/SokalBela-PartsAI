import Link from "next/link";
import { AdminNavigation } from "@/components/pilot/AdminNavigation";
import { redirect } from "next/navigation";
import { portalData, portalSession } from "@/server/portals";

export const dynamic = "force-dynamic";

export default async function ImageLibrary({
  searchParams,
}: {
  searchParams: Promise<{
    org?: string;
    q?: string;
    status?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const session = await portalSession("admin", params.org);
  if (!session?.org) redirect("/admin/");
  const { org, user } = session;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const status = ["approved", "pending"].includes(params.status ?? "")
    ? params.status!
    : "";
  const page = Math.max(
    0,
    Math.min(10000, Math.floor(Number(params.page) || 0)),
  );
  const images = await portalData("admin", user.id, org.id, async (ctx) => {
    const result = await ctx.db.query<{
      id: string;
      part_id: string;
      name: string;
      original_number: string;
      view_type: string;
      attribution: string;
      licence: string;
      approved: boolean;
      illustrative: boolean;
    }>(
      `SELECT m.id,m.part_id,p.name,p.original_number,m.view_type,
        m.attribution,m.licence,m.approved_at IS NOT NULL AS approved,m.illustrative
        FROM part_media m JOIN parts p ON p.id=m.part_id
        WHERE m.removed_at IS NULL AND m.owner_org=$1 AND p.owner_org=$1
        AND ($2='' OR strpos(lower(p.name),lower($2))>0
        OR strpos(lower(p.original_number),lower($2))>0)
        AND ($3='' OR ($3='approved' AND m.approved_at IS NOT NULL)
        OR ($3='pending' AND m.approved_at IS NULL))
        ORDER BY m.created_at DESC,m.id LIMIT 25 OFFSET $4`,
      [org.id, q, status, page * 24],
    );
    return result.rows;
  });
  const scope = "?org=" + org.id;
  const href = (next: number) =>
    "/admin/images/?" +
    new URLSearchParams({ org: org.id, q, status, page: String(next) });

  return (
    <main
      id="main"
      className="content management-page portal-page phase-m-admin"
    >
      <header className="portal-hero">
        <p className="kicker">Automotive master database</p>
        <h1>Technical Image Library</h1>
        <p>Review authorized images in your active workspace.</p>
        <div className="actions">
          <Link className="button secondary" href={"/admin/" + scope}>
            Back to Super Admin
          </Link>
          <Link className="button primary" href={"/admin/parts/" + scope}>
            Find a part to upload images
          </Link>
          <Link href={"/admin/epc/" + scope}>Assembly diagrams</Link>
          <Link href={"/foundation/" + scope + "#technical-images"}>
            Existing image review workflow
          </Link>
        </div>
      </header>
      <AdminNavigation org={org.id} active="images" />
      <section className="workspace-panel">
        <h2>Find and review images</h2>
        <p>Search by part number or filter by approval status.</p>
        <form className="task" action="/admin/images/">
          <input type="hidden" name="org" value={org.id} />
          <label>
            Search image by part number or name
            <input type="search" name="q" defaultValue={q} maxLength={160} />
          </label>
          <label>
            Image approval
            <select name="status" defaultValue={status}>
              <option value="">All images</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending review</option>
            </select>
          </label>
          <button className="button primary">Apply filters</button>
        </form>
        <p>{Math.min(images.length, 24)} images on this page</p>
        {!images.length && <p>No images match these filters.</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.slice(0, 24).map((image) => (
            <article key={image.id} className="workspace-panel">
              <a href={"/api/media/" + image.id + scope}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={"/api/media/" + image.id + scope + "&thumb=1"}
                  alt={image.name + " — " + image.view_type}
                  loading="lazy"
                  width={300}
                  height={240}
                  className="h-48 w-full object-contain"
                />
              </a>
              <h2>{image.name}</h2>
              <p>
                {image.original_number} · {image.view_type}
              </p>
              <p>{image.approved ? "Approved" : "Pending review"}</p>
              {image.illustrative && <p>Illustrative image</p>}
              <p>Source: {image.attribution}</p>
              <p>Licence: {image.licence}</p>
              <Link
                className="button secondary"
                href={"/admin/parts/" + scope + "&part=" + image.part_id}
              >
                Open part and evidence
              </Link>
            </article>
          ))}
        </div>
        <nav className="actions" aria-label="Image library pages">
          {page > 0 && <Link href={href(page - 1)}>Previous</Link>}
          <span>Page {page + 1}</span>
          {images.length > 24 && <Link href={href(page + 1)}>Next</Link>}
        </nav>
        <p>
          Image approval does not independently verify fitment or publish a
          part. Upload and approval rules are unchanged.
        </p>
      </section>
    </main>
  );
}
