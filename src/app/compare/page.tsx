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
    <main id="main" className="content document">
      <h1>Compare published parts</h1>
      <form className="task">
        {["a", "b"].map((k, i) => (
          <label key={k}>
            Catalogue ID {i + 1}
            <input name={k} defaultValue={i ? b : a} required />
          </label>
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
              <caption>Reviewed catalogue information</caption>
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
