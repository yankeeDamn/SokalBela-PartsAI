"use client";

import { useState } from "react";

export function SharePart({ id }: { id: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    const url = new URL("/discover/" + id + "/", window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Product link copied.");
    } catch {
      setMessage("Copy this product link: " + url);
    }
  }
  return (
    <div>
      <button type="button" className="button secondary" onClick={copy}>
        Copy product link
      </button>
      <output aria-live="polite" style={{ overflowWrap: "anywhere" }}>
        {message}
      </output>
    </div>
  );
}
