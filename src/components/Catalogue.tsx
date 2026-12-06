"use client";
import { useState } from "react";
import { searchSamples, families } from "@/modules/search/samples";

export function Catalogue() {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState("");
  const results = searchSamples(query, family);
  return (
    <section
      className="content catalogue"
      id="search"
      aria-labelledby="catalogue-heading"
    >
      <div className="section-title">
        <div>
          <p className="kicker">Parts discovery</p>
          <h2 id="catalogue-heading">
            {process.env.NEXT_PUBLIC_PILOT_ONLY === "1"
              ? "Explore the catalogue"
              : "Try the sample catalogue"}
          </h2>
        </div>
        <span className="demo-label">Demonstration data</span>
      </div>
      <p className="muted">
        Search six fictional records by name or sample reference. Select a
        result to see which markings to collect.
      </p>
      <form
        role="search"
        className="search-form"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(draft);
        }}
      >
        <label className="sr-only" htmlFor="query">
          Part name or sample reference
        </label>
        <span className="magnify" aria-hidden="true" />
        <input
          id="query"
          type="search"
          maxLength={100}
          placeholder="Try brake drum, ব্রেক ড্রাম or DEMO-002"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button className="button primary" type="submit">
          Search
        </button>
      </form>
      <div className="filters" role="group" aria-label="Component family">
        {["", ...families].map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={family === item}
            onClick={() => setFamily(item)}
          >
            {item || "All families"}
          </button>
        ))}
      </div>
      <p className="result-count" aria-live="polite">
        {results.length} sample {results.length === 1 ? "record" : "records"}
        {query && <> for “{query}”</>}
      </p>
      <div className="results">
        {results.map((part) => (
          <details key={part.reference}>
            <summary>
              <span className="reference">{part.reference}</span>
              <strong>{part.name}</strong>
              <span className="family">{part.family}</span>
              <span className="expand" aria-hidden="true">
                +
              </span>
            </summary>
            <div className="result-detail">
              <p>{part.evidence}</p>
              <p className="muted">
                Fictional identity. Vehicle fitment, supplier stock and price
                are unknown.
              </p>
            </div>
          </details>
        ))}
      </div>
      {results.length === 0 && (
        <div className="empty">
          <p>
            No sample matches. Try a part name, a different family or the
            reference stamped on the component.
          </p>
          <button
            className="text-link"
            onClick={() => {
              setQuery("");
              setDraft("");
              setFamily("");
            }}
          >
            Clear search and filters
          </button>
        </div>
      )}
    </section>
  );
}
