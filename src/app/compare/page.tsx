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
          <table>
            <caption>Reviewed catalogue information</caption>
            <tbody>
              {(
                ["name", "manufacturer", "original_number", "category"] as const
              ).map((k) => (
                <tr key={k}>
                  <th>{k.replace("_", " ")}</th>
                  {items.map((p, i) => (
                    <td key={i}>{p?.[k] ?? "Unknown"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p>Comparison does not establish interchangeability.</p>
        </>
      )}
    </main>
  );
}
