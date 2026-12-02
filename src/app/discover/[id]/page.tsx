import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { uuid } from "@/server/catalogue";
import { details } from "@/server/discovery";
export const dynamic = "force-dynamic";
export default async function Part({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const p = await details(id);
  if (!p) notFound();
  return (
    <main id="main" className="content document">
      <p className="kicker">Published identity</p>
      <h1>{p.name}</h1>
      <p>
        {p.manufacturer} · {p.category}
      </p>
      <h2>{p.original_number}</h2>
      <p>
        Identity reviewed {new Date(p.reviewed_at).toISOString().slice(0, 10)}.
        Catalogue ID: {id}
      </p>
      {p.media.map((m) => (
        <figure key={m.id}>
          <a href={"/api/media/" + m.id} target="_blank" rel="noreferrer">
            <Image
              unoptimized
              src={"/api/media/" + m.id + "?thumb=1"}
              alt={m.view_type + " · " + m.attribution}
              height={240}
              width={300}
            />
          </a>
          <figcaption>
            {m.illustrative ? "Illustrative · " : ""}
            {m.view_type} · {m.attribution}
          </figcaption>
        </figure>
      ))}
      {p.claims.map((c) => (
        <p key={c.kind + c.label + c.value}>
          <strong>{c.label}</strong> {c.value} · {c.public_source}
        </p>
      ))}
      {!p.claims.some((c) => c.kind === "compatibility") && (
        <p>Vehicle fitment is unverified.</p>
      )}
      <div className="actions">
        <Link className="text-link" href={"/compare/?a=" + id}>
          Compare parts
        </Link>
        <Link className="text-link" href={"/operations/?part=" + id}>
          Open in workspace
        </Link>
      </div>
    </main>
  );
}
