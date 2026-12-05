"use client";
import { useId, useState } from "react";

type Option = {
  id: string;
  name: string;
  original_number: string;
  manufacturer: string;
};
export function PublishedPartPicker({
  name,
  label,
  initial,
}: {
  name: string;
  label: string;
  initial?: Option | null;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Option[]>(initial ? [initial] : []);
  const [selected, setSelected] = useState(initial?.id ?? "");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  async function find() {
    if (!query.trim() || loading) return;
    setLoading(true);
    setSelected("");
    setOptions([]);
    setStatus("");
    try {
      const response = await fetch(
        "/api/v1/parts/search?" + new URLSearchParams({ q: query.trim() }),
        { cache: "no-store" },
      );
      if (!response.ok) throw Error();
      const matches: Option[] = await response.json();
      setOptions(matches);
      setStatus(
        matches.length
          ? "Choose the matching part below."
          : "No published matches. Try another marking or name.",
      );
    } catch {
      setStatus("Search is unavailable. Please try again.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <fieldset className="part-picker">
      <legend>{label}</legend>
      <label htmlFor={id + "-query"}>Search by part number or name</label>
      <div className="finder-row">
        <input
          id={id + "-query"}
          type="search"
          value={query}
          maxLength={160}
          disabled={loading}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected("");
            setOptions([]);
            setStatus("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void find();
            }
          }}
        />
        <button
          className="button secondary"
          type="button"
          disabled={loading || !query.trim()}
          onClick={find}
        >
          {loading ? "Searching…" : "Find matches"}
        </button>
      </div>
      <label htmlFor={id + "-selection"}>Selected part</label>
      <select
        id={id + "-selection"}
        name={name}
        value={selected}
        required
        onChange={(e) => setSelected(e.target.value)}
      >
        <option value="">Choose a published part</option>
        {options.map((p) => (
          <option key={p.id} value={p.id}>
            {p.original_number} · {p.name} · {p.manufacturer}
          </option>
        ))}
      </select>
      {loading && (
        <div className="skeleton result-skeleton" aria-hidden="true" />
      )}
      <p role="status">{status}</p>
    </fieldset>
  );
}
