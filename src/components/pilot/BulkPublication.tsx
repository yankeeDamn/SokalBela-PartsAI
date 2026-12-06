"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { send } from "./Forms";

type Candidate = {
  id: string;
  name: string;
  original_number: string;
  source: string;
};

export function BulkPublication({
  org,
  candidates,
}: {
  org: string;
  candidates: Candidate[];
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<string[]>([]);
  const router = useRouter();
  const chosen = candidates.filter((part) => selected.includes(part.id));

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !chosen.length) return;
    const fields = new FormData(event.currentTarget);
    const permission = String(fields.get("permission") ?? "").trim();
    if (fields.get("confirmation") !== "PUBLISH" || !permission) return;
    setBusy(true);
    setResults([]);
    try {
      for (const part of chosen) {
        try {
          await send(
            "/api/v1/workspace/admin-direct-publish",
            { id: part.id, permission, confirmation: "PUBLISH" },
            org,
          );
          setResults((old) => [...old, part.original_number + ": Published"]);
          setSelected((old) => old.filter((id) => id !== part.id));
        } catch (error) {
          const reason = error instanceof Error ? error.message : "Failed";
          setResults((old) => [...old, part.original_number + ": " + reason]);
        }
      }
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <details className="workspace-panel">
      <summary>Bulk identity review and publication</summary>
      <p>
        Review sources for each selected part. Use a common permission reference
        only when it covers every selected identity. Images and technical claims
        still require independent approval. Each part is checked separately;
        some may succeed while others fail.
      </p>
      <form className="task" onSubmit={publish}>
        <fieldset disabled={busy}>
          <legend>Eligible workflow candidates on this page</legend>
          <button
            type="button"
            className="button secondary"
            onClick={() => setSelected(candidates.map((part) => part.id))}
          >
            Select all displayed candidates
          </button>
          <button
            type="button"
            className="button secondary"
            onClick={() => setSelected([])}
          >
            Clear selection
          </button>
          {candidates.map((part) => (
            <label key={part.id}>
              <input
                type="checkbox"
                checked={selected.includes(part.id)}
                onChange={(event) =>
                  setSelected((old) =>
                    event.target.checked
                      ? [...old, part.id]
                      : old.filter((id) => id !== part.id),
                  )
                }
              />
              {part.original_number} · {part.name} · Source: {part.source}
            </label>
          ))}
          <p>{chosen.length} selected</p>
          <label>
            Confirmed public display permission reference
            <input name="permission" required maxLength={1200} />
          </label>
          <label>
            <input type="checkbox" required />
            I reviewed every selected identity and confirmed display rights.
          </label>
          <label>
            Type PUBLISH to confirm
            <input name="confirmation" required pattern="PUBLISH" />
          </label>
          <button
            className="button primary"
            disabled={busy || !chosen.length}
          >
            {busy ? "Publishing…" : "Publish selected identities"}
          </button>
        </fieldset>
      </form>
      <div aria-live="polite">
        {results.map((result, index) => (
          <p key={index}>{result}</p>
        ))}
      </div>
    </details>
  );
}
