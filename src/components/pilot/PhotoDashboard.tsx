"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  photoMatch,
  photoStatus,
  type PhotoRow,
} from "@/modules/epc/photo-match";
import { PhotoPreview } from "./PhotoPreview";

type Entry = {
  file: File;
  target?: string;
  name?: string;
  error?: string;
  sent?: boolean;
  failure?: string;
};
export function PhotoDashboard({
  rows,
  org,
  inspect,
}: {
  rows: PhotoRow[];
  org: string;
  inspect: (item: string) => void;
}) {
  const issues = rows.filter((r) => photoStatus(r));
  const [entries, setEntries] = useState<Entry[]>([]);
  const [version, bump] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  const ready = entries.filter((e) => !e.error && !e.sent && e.target);
  function select(files: File[]) {
    bump((v) => v + 1);
    setEntries([]);
    setMessage("");
    if (files.length > 10) {
      setMessage("Choose up to 10 photos per batch.");
      return;
    }
    const list = files.map((file) => ({
      file,
      ...photoMatch(file.name, rows),
    }));
    setEntries(
      list.map((e) => {
        if (e.file.size > 5000000 || !e.file.size)
          return { ...e, error: "Choose a non-empty file up to 5 MB" };
        if (e.target && list.filter((x) => x.target === e.target).length > 1)
          return {
            ...e,
            error: "Duplicate target. Choose one photo per part.",
          };
        return e;
      }),
    );
  }
  return (
    <section aria-label="Component photo coverage">
      <details>
        <summary>
          Photo coverage · {issues.length} of {rows.length} references need
          attention
        </summary>
        <p>
          Checks the displayed image for approval, missing photos and quality
          warnings. Inspect older uploads manually for clarity.
        </p>
        {issues.map((r) => (
          <p key={r.item}>
            <button
              type="button"
              className="button secondary"
              onClick={() => inspect(r.item)}
            >
              Inspect {r.item} · {r.number}
            </button>{" "}
            {r.name} · {photoStatus(r)}
          </p>
        ))}
      </details>
      <details>
        <summary>Bulk upload by part number</summary>
        <p>
          Use the printed number as the filename, including zeros and
          punctuation. Choose up to 10 images, one per part, with the same view,
          source and display rights. Only confirmed matches are sent for review.
        </p>
        <form
          className="task"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || !ready.length) return;
            const data = new FormData(e.currentTarget);
            setBusy(true);
            let saved = 0;
            try {
              for (const entry of ready) {
                setMessage("Uploading " + entry.file.name);
                let failure = "";
                try {
                  const response = await fetch("/api/media", {
                    method: "POST",
                    body: entry.file,
                    headers: {
                      "x-organization": org,
                      "x-part": entry.target!,
                      "x-source": encodeURIComponent(
                        String(data.get("source")),
                      ),
                      "x-rights": encodeURIComponent(
                        String(data.get("rights")),
                      ),
                      "x-view": String(data.get("view")),
                    },
                  });
                  const result = await response.json();
                  if (!response.ok || !result.id) {
                    throw Error(
                      result.error?.message || result.error || "Upload failed",
                    );
                  }
                  saved++;
                } catch (err) {
                  failure =
                    err instanceof Error
                      ? err.message
                      : "Check connection and retry";
                }
                setEntries((old) =>
                  old.map((r) =>
                    r === entry ? { ...r, sent: !failure, failure } : r,
                  ),
                );
              }
            } finally {
              setBusy(false);
              setMessage(
                saved +
                  " of " +
                  ready.length +
                  " sent for independent approval. Check individual results before retrying.",
              );
              if (saved) router.refresh();
            }
          }}
        >
          <label>
            Choose component photos
            <input
              type="file"
              multiple
              accept="image/jpeg,image/webp,image/png"
              disabled={busy}
              onChange={(e) => select(Array.from(e.target.files ?? []))}
            />
          </label>
          {entries.map((entry, i) => (
            <article
              key={version + "-" + i}
              style={{ overflowWrap: "anywhere" }}
            >
              <strong>
                {entry.file.name} · {entry.error || entry.name}
              </strong>
              {entry.sent ? (
                <p>Sent for approval</p>
              ) : (
                !entry.error && (
                  <>
                    <PhotoPreview file={entry.file} />
                    {entry.failure && <p role="alert">{entry.failure}</p>}
                    <label>
                      <input type="checkbox" required disabled={busy} /> I
                      checked this part and image
                    </label>
                  </>
                )
              )}
            </article>
          ))}
          {ready.length > 0 && (
            <>
              <label>
                View for this batch
                <select name="view" disabled={busy}>
                  {[
                    "front",
                    "side",
                    "rear",
                    "dimensions",
                    "exploded",
                    "illustration",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Source for all matched images
                <input name="source" disabled={busy} required maxLength={300} />
              </label>
              <label>
                Display licence for all matched images
                <input name="rights" disabled={busy} required maxLength={300} />
              </label>
              <button className="button primary" disabled={busy}>
                Submit {ready.length} matched photos
              </button>
            </>
          )}
          <output>{message}</output>
        </form>
      </details>
    </section>
  );
}
