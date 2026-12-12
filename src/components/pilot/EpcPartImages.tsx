"use client";

import { PhotoViewer } from "@/components/pilot/PhotoViewer";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { EpcItem, EpcLink, EpcMedia } from "@/modules/epc/schema";
import { Media } from "./Media";
import { send, Task } from "./Forms";

export function EpcPartImages({
  org,
  item,
  part,
  media,
  canUpload,
  reviewers,
  conflict,
  manufacturerId,
  categories,
  source,
}: {
  org: string;
  item: EpcItem;
  part: EpcLink | null;
  media: EpcMedia[];
  canUpload: boolean;
  reviewers: { id: string; name: string }[] | null;
  conflict: boolean;
  manufacturerId: string;
  categories: { id: string; name: string }[];
  source: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("");
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const photo = media.find((m) => m.id === chosen) ?? media[0];

  const draft = photo?.editable_draft && !photo.approved;
  async function updateDraft(operation: "remove" | "restore") {
    if (!part || !draft || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await send(
        "/api/v1/workspace/manage-photo-draft",
        { operation, id: photo.id, part: part.id },
        org,
      );
      setMode("");
      setMessage(
        operation === "remove"
          ? "Draft removed. You can restore it from image history."
          : "Private draft restored.",
      );
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Draft update failed");
    } finally {
      setBusy(false);
    }
  }
  const current = photo?.approved && !photo.removed;
  const live = part && ["verified", "published"].includes(part.state);
  const toggle = (action: string) => setMode(mode === action ? "" : action);
  async function createDraft(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || conflict || !item.number) return;
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      await send(
        "/api/v1/workspace/manage-part",
        {
          operation: "create",
          manufacturer: manufacturerId,
          category: fields.get("category"),
          number: item.number,
          name: item.name,
          source: fields.get("source"),
          permission: fields.get("permission"),
          specifications: {},
        },
        org,
      );
      setOpen(false);
      setMessage("Master draft created. Upload its authorized photographs.");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Draft creation failed");
    } finally {
      setBusy(false);
    }
  }

  if (conflict)
    return (
      <p>
        Resolve the ambiguous component identity before attaching a photograph.
        The original reference remains unchanged.
      </p>
    );

  return (
    <section aria-label="Component image management" className="task">
      <h3>Component photographs</h3>
      {photo && (
        <figure className="epc-component-focus">
          <PhotoViewer
            src={"/api/media/" + photo.id + "?org=" + org}
            label={item.name}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={"/api/media/" + photo.id + "?org=" + org}
              alt={"Component photograph: " + item.name}
              style={{ width: "100%", maxHeight: 240, objectFit: "contain" }}
            />
          </PhotoViewer>
          <figcaption>
            {photo.removed
              ? "Removed"
              : photo.is_primary
                ? "Primary"
                : photo.approved
                  ? "Approved"
                  : draft
                    ? "Private draft"
                    : "Pending independent review"}{" "}
            · {photo.illustrative ? "Illustration" : "Technical image"} ·{" "}
            {photo.view_type}
          </figcaption>
          <p>Source: {photo.attribution}</p>
          {photo.quality_warning && <p>{photo.quality_warning}</p>}
          {photo.pending_change && (
            <p>Awaiting review · {photo.pending_change}</p>
          )}
        </figure>
      )}
      {media.length > 1 && (
        <label>
          View image history and angles
          <select
            value={photo?.id ?? ""}
            onChange={(e) => {
              setChosen(e.target.value);
              setMessage("");
              setMode("");
            }}
          >
            {media.map((m, index) => (
              <option key={m.id} value={m.id}>
                {index + 1} · {m.view_type} ·{" "}
                {m.removed
                  ? "Removed"
                  : m.is_primary
                    ? "Primary"
                    : m.approved
                      ? "Approved"
                      : m.editable_draft
                        ? "Private draft"
                        : "Pending"}
              </option>
            ))}
          </select>
        </label>
      )}
      {!part && item.number && categories.length > 0 && (
        <>
          <p>Create a genuine master draft before attaching photographs.</p>
          <button
            type="button"
            className="button secondary"
            onClick={() => setOpen(!open)}
          >
            {open ? "Cancel draft" : "Create master draft for photos"}
          </button>
          {open && (
            <form className="task" onSubmit={createDraft}>
              <label>
                Category
                <select name="category" required defaultValue="">
                  <option value="">Select actual category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Source document and reference
                <textarea
                  name="source"
                  defaultValue={(source + " · Item " + item.item).slice(
                    0,
                    1200,
                  )}
                  required
                  maxLength={1200}
                />
              </label>
              <label>
                Documented usage permission
                <textarea name="permission" required maxLength={1200} />
              </label>
              <button className="button primary" disabled={busy}>
                Create private draft
              </button>
            </form>
          )}
        </>
      )}
      {part && canUpload && (
        <>
          <div className="actions flex-wrap">
            <button
              type="button"
              className="button primary"
              onClick={() => toggle("upload")}
            >
              Upload
            </button>
            {draft &&
              (photo.removed ? (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => updateDraft("restore")}
                >
                  Restore draft
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => toggle("replace")}
                  >
                    Replace draft
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={busy}
                    onClick={() => updateDraft("remove")}
                  >
                    Remove draft
                  </button>
                </>
              ))}
            {live &&
              photo &&
              photo.approved &&
              !photo.pending_change &&
              (current ? (
                <>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => toggle("replace")}
                  >
                    Replace
                  </button>
                  {!photo.is_primary && (
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => toggle("primary")}
                    >
                      Set as primary
                    </button>
                  )}
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => toggle("remove")}
                  >
                    Remove
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => toggle("restore")}
                >
                  Restore
                </button>
              ))}
          </div>
          <p>
            Drafts stay private. Customers see changes only after independent
            approval. The original diagram and markers stay in place.
          </p>
          {(mode === "upload" ||
            (mode === "replace" &&
              (current || draft) &&
              !photo.removed &&
              !photo.pending_change)) && (
            <Media
              key={mode + photo?.id}
              org={org}
              part={part.id}
              draft={mode === "replace" ? draft : Boolean(reviewers)}
              onSaved={(id) => {
                setChosen(id);
                setMode("");
                setMessage(
                  "Photo saved privately. Independent approval is required for customer display.",
                );
              }}
              replace={mode === "replace" ? photo?.id : undefined}
              before={
                current || draft
                  ? "/api/media/" + photo.id + "?org=" + org
                  : undefined
              }
            />
          )}
          {photo &&
            !photo.pending_change &&
            ["remove", "primary", "restore"].includes(mode) && (
              <Task
                key={mode + photo.id}
                org={org}
                op="request-photo"
                title={"Submit for review · " + mode}
                fields={[
                  {
                    key: "reason",
                    label: "Reason for change (up to 300 characters)",
                  },
                ]}
                fixed={{ operation: mode, id: photo.id }}
              />
            )}
        </>
      )}
      {part &&
        reviewers &&
        (reviewers.length ? (
          <Task
            org={org}
            op="assign-photo-reviewer"
            title="Assign photo reviewer"
            fields={[
              {
                key: "reviewer",
                label: "Independent image verifier",
                options: reviewers,
              },
            ]}
            fixed={{ id: part.id }}
          />
        ) : (
          <p>
            A different active verifier or admin is needed for publication. You
            can save private drafts now.
          </p>
        ))}
      {part && !canUpload && (
        <p>
          Photo updates require an eligible master draft or a verified part with
          an assigned independent reviewer and an authorized uploader.
        </p>
      )}
      {part && (
        <Link href={"/foundation/?org=" + org + "#technical-images"}>
          Review image evidence
        </Link>
      )}
      {message && <p aria-live="polite">{message}</p>}
    </section>
  );
}
