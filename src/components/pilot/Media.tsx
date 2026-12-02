"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function Media({ org, part }: { org: string; part: string }) {
  const [msg, set] = useState("");
  const router = useRouter();
  return (
    <form
      className="task"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const file = f.get("file") as File;
        try {
          const r = await fetch("/api/media", {
            method: "POST",
            body: file,
            headers: {
              "x-organization": org,
              "x-part": part,
              "x-source": encodeURIComponent(String(f.get("source"))),
              "x-rights": encodeURIComponent(String(f.get("rights"))),
              "x-view": String(f.get("view")),
              "x-dataset-rights": f.get("datasets") ? "yes" : "no",
            },
          });
          if (!r.ok) throw Error((await r.json()).error);
          set("Image saved for review.");
          router.refresh();
        } catch (err) {
          set(err instanceof Error ? err.message : "Upload failed");
        }
      }}
    >
      <label>
        Authorized image (3 MB)
        <input
          required
          type="file"
          name="file"
          accept="image/png,image/jpeg,image/webp"
        />
      </label>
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
        <input required name="source" />
      </label>
      <label>
        Display licence
        <input required name="rights" />
      </label>
      <label>
        <input type="checkbox" name="datasets" /> Rights also permit dataset
        redistribution
      </label>
      <button className="button primary">Add image</button>
      <output>{msg}</output>
    </form>
  );
}
