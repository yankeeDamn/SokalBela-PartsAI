"use client";

import { useState } from "react";

export function SharePart({
  id,
  name,
  number,
}: {
  id: string;
  name: string;
  number: string;
}) {
  const [message, setMessage] = useState("");
  const [manualLink, setManualLink] = useState("");
  const [busy, setBusy] = useState(false);
  const link = () =>
    new URL("/discover/" + id + "/", window.location.origin).href;

  async function copy() {
    const url = link();
    setManualLink("");
    setMessage("");
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Product link copied.");
    } catch {
      setManualLink(url);
      setMessage("Copy this product link manually.");
    }
  }

  async function share() {
    if (busy) return;
    setMessage("");
    setManualLink("");
    if (!navigator.share) return copy();
    setBusy(true);
    try {
      const data = {
        title: name + " · SokalBela Parts AI",
        text: name + " · Part number: " + number,
        url: link(),
      };
      if (navigator.canShare && !navigator.canShare(data)) await copy();
      else await navigator.share(data);
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) await copy();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="actions flex-wrap">
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={share}
        >
          Share part
        </button>
        <button type="button" className="button secondary" onClick={copy}>
          Copy product link
        </button>
      </div>
      <output aria-live="polite" style={{ overflowWrap: "anywhere" }}>
        {message}
      </output>
      {manualLink && (
        <label>
          Public part link
          <input
            type="url"
            readOnly
            value={manualLink}
            onFocus={(event) => event.currentTarget.select()}
            style={{ width: "100%", minWidth: 0 }}
          />
        </label>
      )}
    </div>
  );
}
