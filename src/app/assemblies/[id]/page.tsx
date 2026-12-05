import Link from "next/link";
import { notFound } from "next/navigation";
import { customerAssembly } from "@/server/public-epc";
import { CustomerEpc } from "@/components/pilot/CustomerEpc";
import { uuid } from "@/server/catalogue";

export const dynamic = "force-dynamic";

export default async function AssemblyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ part?: string }>;
}) {
  const { id } = await params;
  const { part } = await searchParams;
  if (!uuid.safeParse(id).success) notFound();
  const a = await customerAssembly(id);
  if (!a) notFound();
  const anchor = a.items.find((i) => i.part_id === part)?.part_id;
  return (
    <main id="main" className="content customer-journey portal-page">
      <Link
        className="text-link"
        href={anchor ? "/discover/" + anchor + "/" : "/discover/"}
      >
        Back to parts
      </Link>
      <header className="portal-hero">
        <p className="kicker">Electronic Parts Catalogue</p>
        <h1>{a.title}</h1>
        <p>
          {a.manufacturer} · Source: {a.source}
        </p>
        <p>Source assembly diagram released by the catalogue administrator.</p>
      </header>
      <CustomerEpc image={a.image} items={a.items} anchor={anchor} />
    </main>
  );
}
