import Link from "next/link";
import { PublishedPartPicker } from "@/components/PublishedPartPicker";
import { details } from "@/server/discovery";
import { uuid } from "@/server/catalogue";
export const dynamic = "force-dynamic";
export default async function Compare({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const { a, b } = await searchParams;
  const items = await Promise.all(
    [a, b].map((id) => (uuid.safeParse(id).success ? details(id!) : null)),
  );
  return (
    <main id="main" className="content management-page customer-journey">
      <Link className="text-link" href="/discover/">
        Back to parts search
      </Link>
      <h1>Compare published parts</h1>
      <p className="muted">
        Choose two parts to compare their reviewed specifications and vehicle
        fitment.
      </p>
      <form className="task compare-picker">
        {["a", "b"].map((k, i) => (
          <PublishedPartPicker
            key={k + (items[i]?.id ?? "")}
            name={k}
            label={i ? "Second part" : "First part"}
            initial={
              items[i] && {
                id: items[i].id,
                name: items[i].name,
                original_number: items[i].original_number,
                manufacturer: items[i].manufacturer,
              }
            }
          />
        ))}
        <button className="button primary">Compare</button>
      </form>
      {a && b && (
        <>
          <div
            className="comparison-scroll"
            role="region"
            aria-label="Part comparison"
            tabIndex={0}
          >
            <table className="comparison-table">
              <caption>
                Published catalogue information and reviewed evidence
              </caption>
              <thead>
                <tr>
                  <th scope="col">Attribute</th>
                  {items.map((p, i) => (
                    <th key={i} scope="col">
                      {p?.original_number ?? "Part unavailable"}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Identity review</th>
                  {items.map((p, i) => (
                    <td key={i}>
                      {!p
                        ? "Unknown"
                        : p.independently_reviewed
                          ? "Independently reviewed"
                          : "Independent review not recorded"}
                    </td>
                  ))}
                </tr>
                {(
                  [
                    "name",
                    "manufacturer",
                    "original_number",
                    "category",
                  ] as const
                ).map((k) => (
                  <tr key={k}>
                    <th scope="row">
                      {
                        {
                          name: "Part name",
                          manufacturer: "Manufacturer",
                          original_number: "Part number",
                          category: "Category",
                        }[k]
                      }
                    </th>
                    {items.map((p, i) => (
                      <td key={i}>{p?.[k] ?? "Unknown"}</td>
                    ))}
                  </tr>
                ))}
                {(
                  [
                    ["oem", "Reviewed OEM cross-references"],
                    ["specification", "Technical specifications"],
                    ["compatibility", "Vehicle fitment"],
                    ["alternative", "Approved alternatives"],
                  ] as const
                ).map(([kind, label]) => (
                  <tr key={kind}>
                    <th scope="row">{label}</th>
                    {items.map((p, i) => {
                      const claims =
                        p?.claims.filter((c) => c.kind === kind) ?? [];
                      return (
                        <td key={i}>
                          {claims.length
                            ? claims.map((c, index) => (
                                <p key={index}>
                                  <strong>{c.label}</strong> {c.value}
                                  <br />
                                  <small>{c.public_source}</small>
                                </p>
                              ))
                            : "No reviewed evidence"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>Comparison does not establish interchangeability.</p>
        </>
      )}
    </main>
  );
}
