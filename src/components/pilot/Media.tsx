"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PhotoPreview } from "./PhotoPreview";
export function Media({
  org,
  part,
  replace,
  before,
  draft,
  onSaved,
}: {
  org: string;
  part: string;
  replace?: string;
  before?: string;
  draft?: boolean;
  onSaved?: (id: string) => void;
}) {
  const [file, setFile] = useState<File>();
  const [version, bump] = useState(0);
  const [msg, set] = useState("");
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const router = useRouter();
  return (
    <form
      className="task"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const file = f.get("file") as File;
        if (busy) return;
        if (file.size > 5000000) {
          set("Choose an image up to 5 MB.");
          return;
        }
        setBusy(true);
        set("Uploading and processing image…");
        try {
          const r = await fetch("/api/media", {
            method: "POST",
            body: file,
            headers: {
              "x-organization": org,
              "x-part": part,
              ...(replace
                ? { [draft ? "x-replace-draft" : "x-replace"]: replace }
                : {}),
              "x-source": encodeURIComponent(String(f.get("source"))),
              "x-rights": encodeURIComponent(String(f.get("rights"))),
              "x-view": String(f.get("view")),
              "x-dataset-rights": f.get("datasets") ? "yes" : "no",
            },
          });
          const result = await r.json();
          if (!r.ok)
            throw Error(
              result.error?.message ?? result.error ?? "Upload failed",
            );
          form.reset();
          setFile(undefined);
          set("Image saved for review.");
          onSaved?.(result.id);
          router.refresh();
        } catch (err) {
          set(err instanceof Error ? err.message : "Upload failed");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <input
          type="checkbox"
          checked={camera}
          disabled={busy}
          onChange={(e) => {
            setCamera(e.target.checked);
            setFile(undefined);
          }}
        />{" "}
        Use phone camera
      </label>
      <label>
        Authorized image (up to 5 MB)
        <input
          required
          type="file"
          name="file"
          onChange={(e) => {
            setFile(e.target.files?.[0]);
            bump((v) => v + 1);
            set("");
          }}
          key={camera ? "camera" : "file"}
          capture={camera ? "environment" : undefined}
          disabled={busy}
          accept="image/png,image/jpeg,image/webp"
        />
      </label>
      {file &&
        (file.size > 5000000 ? (
          <p role="alert">Choose an image up to 5 MB.</p>
        ) : (
          <PhotoPreview key={version} file={file} before={before} />
        ))}
      <label>
        View
        <select name="view">
          {[
            "front",
            "rear",
            "side",
            "dimensions",
            "exploded",
            "illustration",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Source attribution
        <input required name="source" maxLength={300} />
      </label>
      <label>
        Display licence
        <input required name="rights" maxLength={300} />
      </label>
      <label>
        <input type="checkbox" name="datasets" /> Rights also permit dataset
        redistribution
      </label>
      <button className="button primary" disabled={busy}>
        {busy
          ? "Uploading…"
          : draft
            ? replace
              ? "Replace private draft"
              : "Save private draft"
            : replace
              ? "Submit replacement"
              : "Add image"}
      </button>
      <output>{msg}</output>
    </form>
  );
}
