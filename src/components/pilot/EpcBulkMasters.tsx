"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  suggestedCategory,
  type MasterCandidate,
} from "@/modules/epc/master-candidates";
import { send } from "./Forms";

export function EpcBulkMasters({
  org,
  id,
  revision,
  candidates,
  categories,
}: {
  org: string;
  id: string;
  revision: string;
  candidates: MasterCandidate[];
  categories: { id: string; name: string }[];
}) {
  const router = useRouter();
  const ready = candidates.filter((c) => c.status === "ready");
  const [selected, setSelected] = useState<string[]>([]);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [reviewed, setReviewed] = useState(false);
  const [bulkCategory, setBulkCategory] = useState("");
  const [permission, setPermission] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const categoryFor = (c: MasterCandidate) =>
    choices[c.item] ?? suggestedCategory(c.name, categories);
  const chosen = ready.filter((c) => selected.includes(c.item));
  const missing = chosen.filter((c) => !categoryFor(c));
  const blocker = !chosen.length
    ? "Select at least one ready component."
    : chosen.length > 50
      ? "Select no more than 50 components per batch."
      : missing.length
        ? "Choose categories for references: " +
          missing.map((c) => c.references.join(", ")).join("; ")
        : !permission.trim()
          ? "Enter your documented usage permission."
          : !reviewed
            ? "Confirm the review after checking all selections."
            : "";
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || blocker) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await send(
        "/api/v1/workspace/epc",
        {
          operation: "create-master-drafts",
          id,
          revision,
          reviewed,
          permission: permission.trim(),
          entries: chosen.map((c) => ({
            item: c.item,
            category: categoryFor(c),
          })),
        },
        org,
      );
      setMessage(
        result.created.length +
          " private master drafts created; " +
          result.skipped +
          " existing records skipped. Exact matches will refresh automatically.",
      );
      setSelected([]);
      setReviewed(false);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Creation failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="epc-master-drafts" className="workspace-panel">
      <h2>Bulk create master parts</h2>
      <p>
        Use the exact printed numbers and descriptions from the saved source. No
        specifications, stock, prices or fitment are inferred. All new records
        remain private drafts until separately reviewed.
      </p>
      <p>
        {ready.length} ready ·{" "}
        {candidates.filter((c) => c.status === "existing").length} existing ·{" "}
        {
          candidates.filter(
            (c) => c.status === "conflict" || c.status === "missing",
          ).length
        }{" "}
        blocked groups
      </p>
      <form className="task" onSubmit={save}>
        <div className="actions flex-wrap">
          <button
            type="button"
            className="button secondary"
            disabled={busy || !ready.length}
            onClick={() => {
              setSelected(ready.slice(0, 50).map((c) => c.item));
              setReviewed(false);
            }}
          >
            Select up to 50 ready candidates
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => {
              setSelected([]);
              setReviewed(false);
            }}
          >
            Clear selection
          </button>
        </div>
        <div className="workspace-panel">
          <p>
            {chosen.length} selected · {missing.length} missing categories
          </p>
          {missing.length > 0 && (
            <>
              <p>
                Missing references:{" "}
                {missing.map((c) => c.references.join(", ")).join("; ")}
              </p>
              <label>
                Category for selected components without a category
                <select
                  value={bulkCategory}
                  disabled={busy}
                  onChange={(e) => setBulkCategory(e.target.value)}
                >
                  <option value="">Choose a category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="button secondary"
                disabled={busy || !bulkCategory}
                onClick={() => {
                  setChoices((old) => ({
                    ...old,
                    ...Object.fromEntries(
                      missing.map((c) => [c.item, bulkCategory]),
                    ),
                  }));
                  setReviewed(false);
                }}
              >
                Assign category to missing selections
              </button>
              <p>
                Only empty selections are filled. Check each assignment before
                confirming the review.
              </p>
            </>
          )}
        </div>
        {candidates.map((c) => (
          <article key={c.item} className="workspace-panel">
            <label>
              <input
                type="checkbox"
                disabled={busy || c.status !== "ready"}
                checked={chosen.some((entry) => entry.item === c.item)}
                onChange={(e) => {
                  setSelected((old) =>
                    e.target.checked
                      ? [...old, c.item]
                      : old.filter((item) => item !== c.item),
                  );
                  setReviewed(false);
                }}
              />{" "}
              Reference {c.references.join(", ")} · {c.number || "No number"} ·{" "}
              {c.name}
            </label>
            <p>{c.reason}</p>
            {c.status === "ready" && (
              <label>
                Category for item {c.item}
                <select
                  aria-label={"Category for item " + c.item}
                  value={categoryFor(c)}
                  disabled={busy}
                  onChange={(e) => {
                    setChoices((old) => ({ ...old, [c.item]: e.target.value }));
                    setReviewed(false);
                  }}
                >
                  <option value="">Choose a category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </article>
        ))}
        <label>
          Documented usage permission for selected master records
          <textarea
            name="permission"
            required
            maxLength={1200}
            rows={3}
            disabled={busy}
            value={permission}
            onChange={(e) => {
              setPermission(e.target.value);
              setReviewed(false);
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={reviewed}
            disabled={busy}
            onChange={(e) => setReviewed(e.target.checked)}
          />{" "}
          I checked the source identities, selected categories and documented
          usage rights. Create private drafts only.
        </label>
        <p>{chosen.length} selected (maximum 50 per batch).</p>
        {blocker && <p role="status">{blocker}</p>}
        <button className="button primary" disabled={busy || Boolean(blocker)}>
          {busy ? "Creating drafts…" : "Create selected master drafts"}
        </button>
        <output>{message}</output>
      </form>
      <a href="#epc-release">Review publication eligibility</a>
    </section>
  );
}
