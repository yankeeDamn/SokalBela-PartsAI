"use client";
import { useState } from "react";
export function Enquiry({
  kind,
  email,
}: {
  kind: "supplier" | "demo";
  email: string;
}) {
  const [brief, setBrief] = useState("");
  const title =
    kind === "supplier" ? "Supplier pilot enquiry" : "Business demo request";
  function download() {
    const url = URL.createObjectURL(
      new Blob([brief], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "SokalBela-" + kind + "-enquiry.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <p className="muted">
        {email
          ? "Prepare an enquiry and send it using your email app."
          : "Prepare a brief to share with your pilot contact. The pilot mailbox has not been announced."}
      </p>
      <form
        className="enquiry"
        onChange={() => setBrief("")}
        onSubmit={(event) => {
          event.preventDefault();
          const controls = event.currentTarget.elements;
          function value(id: string) {
            const field = controls.namedItem(id) as
              HTMLInputElement | HTMLTextAreaElement;
            return field.value.trim();
          }
          setBrief(
            [
              title,
              "Business: " + value("business"),
              "Contact email: " + value("reply"),
              "Requirement: " + value("need"),
            ].join("\n"),
          );
        }}
      >
        <label>
          Business name
          <input
            id="business"
            required
            maxLength={120}
            pattern=".*\S.*"
            autoComplete="organization"
          />
        </label>
        <label>
          Business contact email
          <input
            id="reply"
            type="email"
            required
            maxLength={180}
            autoComplete="email"
          />
        </label>
        <label>
          What would you like to discuss?
          <textarea
            id="need"
            required
            maxLength={700}
            rows={4}
            placeholder={
              kind === "supplier"
                ? "Product families, service region or catalogue format"
                : "Parts you source and the workflow you want to try"
            }
          />
        </label>
        <button type="submit" className="button primary">
          Prepare enquiry
        </button>
      </form>
      {brief && (
        <section className="brief" aria-label="Prepared enquiry">
          <h2>Your enquiry is ready</h2>
          <p>
            Download the brief to share it. Preparing it here does not send a
            request.
          </p>
          <pre>{brief}</pre>
          <div className="actions">
            <button className="button primary" onClick={download}>
              Download brief
            </button>
            {email && (
              <a
                className="button secondary"
                href={`mailto:${email}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(brief)}`}
              >
                Open email draft
              </a>
            )}
          </div>
        </section>
      )}
    </>
  );
}
