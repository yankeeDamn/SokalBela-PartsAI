"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { epcItems } from "@/modules/epc/schema";

export function OriginalDiagram({
  org,
  manufacturers,
}: {
  org: string;
  manufacturers: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [image, setImage] = useState("");
  const [rows, setRows] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const items = epcItems.parse(
        rows
          .trim()
          .split(/\r?\n/)
          .map((line) => {
            const [item, number, name, x, y] = line.split("\t");
            return {
              item,
              number,
              name,
              quantity: null,
              wear: false,
              points: [
                {
                  x: x?.trim() ? Number(x) : NaN,
                  y: y?.trim() ? Number(y) : NaN,
                },
              ],
            };
          }),
      );
      const response = await fetch("/api/epc/image", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-organization": org,
        },
        body: JSON.stringify({
          operation: "import",
          manufacturer: fields.get("manufacturer"),
          title: fields.get("title"),
          source: fields.get("source"),
          rights: fields.get("rights"),
          confirmPrivate: fields.get("confirm") === "on",
          image: image.split(",")[1],
          items,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Import failed");
      router.push("/admin/epc/?org=" + org + "&assembly=" + result.id);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="task" onSubmit={save}>
      <p>
        Build a private interactive assembly from your own drawing or an
        authorized image. Enter confirmed positions; no fitment is inferred.
      </p>
      <label>
        Manufacturer
        <select name="manufacturer" required>
          <option value="">Select manufacturer</option>
          {manufacturers.map((manufacturer) => (
            <option key={manufacturer.id} value={manufacturer.id}>
              {manufacturer.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Assembly title
        <input name="title" required maxLength={160} />
      </label>
      <label>
        Original artwork source
        <input name="source" required maxLength={1200} />
      </label>
      <label>
        Usage rights reference
        <input name="rights" required maxLength={1200} />
      </label>
      <label>
        Original or authorized PNG, JPEG or WebP (up to 5 MB; 4096 pixels per
        side)
        <input
          type="file"
          required
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            setImage("");
            const file = event.target.files?.[0];
            if (!file || file.size > 5000000) {
              setMessage("Choose an upright PNG, JPEG or WebP up to 5 MB.");
              return;
            }
            const reader = new FileReader();
            reader.onload = () => setImage(String(reader.result));
            reader.onerror = () =>
              setMessage("Unable to read the selected image.");
            reader.readAsDataURL(file);
          }}
        />
      </label>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="Private source preview" width={320} />
      )}
      <label>
        Component rows (tab separated: item, part number, name, X%, Y%)
        <textarea
          required
          value={rows}
          onChange={(event) => setRows(event.target.value)}
          rows={6}
        />
      </label>
      <label>
        <input type="checkbox" name="confirm" required /> I confirm private
        evaluation rights and reviewed component positions.
      </label>
      <button className="button primary" disabled={busy || !image}>
        {busy ? "Processing image…" : "Create private diagram"}
      </button>
      <output role="status">{message}</output>
    </form>
  );
}
