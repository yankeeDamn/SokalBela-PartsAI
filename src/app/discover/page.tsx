import Link from "next/link";
import { Capture } from "@/components/pilot/Capture";
import { search } from "@/server/catalogue";

export const dynamic = "force-dynamic";
export default async function Discovery({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    brand?: string;
    offset?: string;
    camera?: string;
  }>;
}) {
  const p = await searchParams;
  const q = (p.q ?? "").slice(0, 160),
    brand = (p.brand ?? "").slice(0, 160);
  const offset = Math.min(10000, Math.max(0, parseInt(p.offset ?? "0") || 0));
  const records = await search(q, null, offset, brand);
  return (
    <main id="main" className="content pilot-section">
      <p className="kicker">Public discovery</p>
      <h1>Published parts catalogue</h1>
      <form className="task" action="/discover/">
        <label>
          Part number, name or alias
          <input name="q" defaultValue={q} maxLength={160} />
        </label>
        <label>
          Manufacturer (optional)
          <input name="brand" defaultValue={brand} />
        </label>
        <button className="button primary">Find parts</button>
      </form>
      <details
        className="workspace-panel"
        id="camera"
        open={p.camera === "1" || undefined}
      >
        <summary>Identify a part with your camera</summary>
        <Capture />
      </details>
      {records.map((p) => (
        <article key={p.id} className="workspace-panel">
          <Link href={"/discover/" + p.id + "/"}>
            <strong>{p.name}</strong> · {p.original_number}
          </Link>
          <p>
            {p.manufacturer} · {p.category} · {p.match}
          </p>
          <Link className="text-link" href={"/suppliers/?part=" + p.id}>
            Find verified suppliers
          </Link>
        </article>
      ))}
      {!records.length && (
        <p>
          No published matches.{" "}
          <Link className="text-link" href="/workspace/">
            Request identification in your workspace
          </Link>
          .
        </p>
      )}
      {records.length === 25 && (
        <Link
          className="text-link"
          href={
            "?" + new URLSearchParams({ q, brand, offset: String(offset + 25) })
          }
        >
          Next results
        </Link>
      )}
    </main>
  );
}
