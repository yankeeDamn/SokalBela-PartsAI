"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { send } from "./Forms";

type Choice = { id: string; name: string };
type Draft = {
  id: string;
  manufacturer_id: string;
  category_id: string;
  original_number: string;
  name: string;
  aliases: string;
  source: string;
  permission: string;
  specifications: Record<string, string>;
};

export function PartEditor({
  org,
  manufacturers,
  categories,
  draft,
}: {
  org: string;
  manufacturers: Choice[];
  categories: Choice[];
  draft?: Draft;
}) {
  const router = useRouter();
  const [specs, setSpecs] = useState(
    Object.entries(draft?.specifications ?? {}).map(([name, value], id) => ({
      id,
      name,
      value,
    })),
  );
  const [sequence, setSequence] = useState(specs.length);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setMessage("");
    const entries = specs.filter((s) => s.name.trim() || s.value.trim());
    if (
      entries.some((s) => !s.name.trim() || !s.value.trim()) ||
      new Set(entries.map((s) => s.name.trim().toLowerCase())).size !==
        entries.length
    ) {
      setMessage("Enter unique specification names and their values.");
      return;
    }
    setBusy(true);
    try {
      const result = await send(
        "/api/v1/workspace/manage-part",
        {
          ...Object.fromEntries(new FormData(e.currentTarget)),
          operation: draft ? "edit" : "create",
          id: draft?.id,
          specifications: Object.fromEntries(
            entries.map((s) => [s.name.trim(), s.value.trim()]),
          ),
        },
        org,
      );
      setMessage("Draft saved. Independent review is required.");
      router.push("/admin/parts/?org=" + org + "&part=" + result.id);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save draft");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="task" onSubmit={submit}>
      <label>
        Manufacturer
        <select
          name="manufacturer"
          defaultValue={draft?.manufacturer_id ?? ""}
          required
        >
          <option value="">Select manufacturer</option>
          {manufacturers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Category
        <select
          name="category"
          defaultValue={draft?.category_id ?? ""}
          required
        >
          <option value="">Select category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Original part number
        <input
          name="number"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Enter the exact printed part number"
          defaultValue={draft?.original_number}
          maxLength={160}
          required
        />
      </label>
      <label>
        Product name
        <input
          name="name"
          placeholder="Enter the name from the catalogue"
          defaultValue={draft?.name}
          maxLength={160}
          required
        />
      </label>
      <label>
        Search aliases (optional)
        <input name="aliases" defaultValue={draft?.aliases} maxLength={500} />
      </label>
      <label>
        Source document, owner and page
        <textarea
          name="source"
          rows={3}
          placeholder="Document name, manufacturer and page number"
          defaultValue={draft?.source}
          maxLength={1200}
          required
        />
      </label>
      <label>
        Display permission reference
        <textarea
          name="permission"
          rows={3}
          placeholder="Enter the documented permission reference"
          defaultValue={draft?.permission}
          maxLength={1200}
          required
        />
      </label>
      <div>
        <h3>Technical specifications</h3>
        <p>Enter values and units from your source, not estimates.</p>
        {specs.map((s) => (
          <div className="workspace-panel" key={s.id}>
            <label>
              Specification name
              <input
                value={s.name}
                maxLength={160}
                onChange={(e) =>
                  setSpecs((old) =>
                    old.map((v) =>
                      v.id === s.id ? { ...v, name: e.target.value } : v,
                    ),
                  )
                }
              />
            </label>
            <label>
              Value and unit
              <input
                value={s.value}
                maxLength={160}
                onChange={(e) =>
                  setSpecs((old) =>
                    old.map((v) =>
                      v.id === s.id ? { ...v, value: e.target.value } : v,
                    ),
                  )
                }
              />
            </label>
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                setSpecs((old) => old.filter((v) => v.id !== s.id))
              }
            >
              Remove field
            </button>
          </div>
        ))}
        <button
          type="button"
          className="button secondary"
          disabled={specs.length >= 50}
          onClick={() => {
            setSpecs((old) => [...old, { id: sequence, name: "", value: "" }]);
            setSequence(sequence + 1);
          }}
        >
          Add specification
        </button>
      </div>
      <button className="button primary" disabled={busy}>
        {busy ? "Saving…" : draft ? "Save draft changes" : "Create draft part"}
      </button>
      <output aria-live="polite">{message}</output>
    </form>
  );
}
