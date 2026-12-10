"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "./Forms";

type Row = {
  id: string;
  name: string;
  original_number: string;
  manufacturer: string;
  category: string;
  state: string;
  reviewer: string | null;
  contributor: string;
  owner_org: string;
  source: string;
  permission: string;
};
type Step = "submitted" | "under_review" | "verified" | "published";
const labels: Record<Step, string> = {
  submitted: "Submit drafts",
  under_review: "Assign independent reviewer",
  verified: "Verify reviewed identities",
  published: "Publish verified master parts",
};

export function BulkReview({
  org,
  user,
  grants,
  rows,
  reviewers,
}: {
  org: string;
  user: string;
  grants: string[];
  rows: Row[];
  reviewers: { id: string; name: string }[];
}) {
  const router = useRouter();
  const admin = grants.some((g) => ["admin", "catalogue"].includes(g));
  const verifier = grants.some((g) => ["admin", "verifier"].includes(g));
  const [step, setStep] = useState<Step>("submitted");
  const [selected, setSelected] = useState<string[]>([]);
  const [reviewer, setReviewer] = useState("");
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const eligible = rows.filter((r) => {
    if (step === "submitted")
      return (
        r.owner_org === org &&
        r.contributor === user &&
        ["draft", "needs_correction"].includes(r.state)
      );
    if (step === "under_review")
      return admin && r.owner_org === org && r.state === "submitted";
    if (step === "verified")
      return (
        verifier &&
        r.state === "under_review" &&
        r.reviewer === user &&
        r.contributor !== user
      );
    return (
      admin &&
      r.owner_org === org &&
      r.state === "verified" &&
      Boolean(r.reviewer) &&
      r.reviewer !== r.contributor
    );
  });
  const chosen = eligible.filter((r) => selected.includes(r.id));
  const availableReviewers = reviewers.filter((r) =>
    chosen.every((part) => part.contributor !== r.id),
  );
  const blocked =
    !chosen.length ||
    !confirmed ||
    (step === "under_review" &&
      !availableReviewers.some((r) => r.id === reviewer)) ||
    (step === "verified" && chosen.some((r) => !evidence[r.id]?.trim()));

  async function save() {
    if (blocked || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await send(
        "/api/v1/workspace/bulk-review",
        {
          step,
          confirmed,
          ...(step === "under_review" ? { reviewer } : {}),
          entries: chosen.map((r) => ({
            id: r.id,
            ...(step === "verified" ? { evidence: evidence[r.id].trim() } : {}),
          })),
        },
        org,
      );
      setMessage(
        result.count + " master records updated to " + result.state + ".",
      );
      setSelected([]);
      setConfirmed(false);
      setEvidence({});
      router.refresh();
    } catch (err) {
      setMessage(
        (err instanceof Error ? err.message : "Batch failed") +
          " No records in this batch were changed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="workspace-panel" aria-label="Bulk technical review">
      <h3>Bulk technical review and publication</h3>
      <p>
        Process up to 50 records shown in this queue. Each transition uses the
        existing independent review and publication safeguards.
      </p>
      <label>
        Batch action
        <select
          aria-label="Batch action"
          value={step}
          disabled={busy}
          onChange={(e) => {
            setStep(e.target.value as Step);
            setSelected([]);
            setConfirmed(false);
            setMessage("");
          }}
        >
          <option value="submitted">{labels.submitted}</option>
          {admin && <option value="under_review">{labels.under_review}</option>}
          {verifier && <option value="verified">{labels.verified}</option>}
          {admin && <option value="published">{labels.published}</option>}
        </select>
      </label>
      <p>{eligible.length} eligible records for this action.</p>
      {step === "verified" ? (
        <p>
          Inspect the source, number, category and rights of each identity.
          Select only checked records and enter individual review evidence.
        </p>
      ) : (
        <button
          type="button"
          className="button secondary"
          disabled={busy || !eligible.length}
          onClick={() => {
            setSelected(eligible.slice(0, 50).map((r) => r.id));
            setConfirmed(false);
          }}
        >
          Select all eligible records
        </button>
      )}
      {eligible.map((r) => (
        <article key={r.id} className="workspace-panel">
          <label>
            <input
              type="checkbox"
              checked={selected.includes(r.id)}
              disabled={busy}
              onChange={(e) => {
                setSelected((old) =>
                  e.target.checked
                    ? [...old, r.id]
                    : old.filter((id) => id !== r.id),
                );
                setConfirmed(false);
              }}
            />{" "}
            {r.original_number} · {r.name}
          </label>
          <p>
            {r.manufacturer} · {r.category}
          </p>
          <p>Source: {r.source}</p>
          <p>Recorded display permission: {r.permission}</p>
          {step === "verified" && selected.includes(r.id) && (
            <label>
              Evidence for {r.original_number}
              <textarea
                required
                maxLength={1200}
                value={evidence[r.id] ?? ""}
                onChange={(e) => {
                  setEvidence((old) => ({ ...old, [r.id]: e.target.value }));
                  setConfirmed(false);
                }}
              />
            </label>
          )}
        </article>
      ))}
      {step === "under_review" && (
        <label>
          Assign selected records to
          <select
            value={reviewer}
            disabled={busy}
            onChange={(e) => {
              setReviewer(e.target.value);
              setConfirmed(false);
            }}
          >
            <option value="">Choose independent reviewer</option>
            {availableReviewers.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {step === "published" && (
        <p>
          Every selected identity must have documented public display rights.
          This publishes master records only, not the assembly or unapproved
          photos.
        </p>
      )}
      <label>
        <input
          type="checkbox"
          checked={confirmed}
          disabled={busy || !chosen.length}
          onChange={(e) => setConfirmed(e.target.checked)}
        />{" "}
        I confirm this action for the selected records and have checked the
        required evidence and rights.
      </label>
      <p>{chosen.length} selected.</p>
      <button
        type="button"
        className="button primary"
        disabled={blocked || busy}
        onClick={save}
      >
        {busy ? "Processing…" : labels[step]}
      </button>
      <output>{message}</output>
    </section>
  );
}
