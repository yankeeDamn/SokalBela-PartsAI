"use client";
import { useEffect, useState } from "react";
import { photoWarning } from "@/modules/epc/photo-quality";
import { PhotoViewer } from "./PhotoViewer";

export function PhotoPreview({
  file,
  before,
}: {
  file: File;
  before?: string;
}) {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("Checking quality…");
  useEffect(() => {
    const src = URL.createObjectURL(file);
    // Only decode files selected locally. Server validation remains authoritative.
    const image = new Image();
    image.onload = () => {
      const w = image.naturalWidth,
        h = image.naturalHeight;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((192 * w) / Math.max(w, h)));
      canvas.height = Math.max(1, Math.round((192 * h) / Math.max(w, h)));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setMessage("Preview unavailable");
        return;
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const pixels = new Uint8Array(data.length / 4);
      for (let i = 0; i < pixels.length; i++)
        pixels[i] =
          0.299 * data[4 * i] +
          0.587 * data[4 * i + 1] +
          0.114 * data[4 * i + 2];
      setMessage(
        w +
          " × " +
          h +
          " · " +
          (w * h > 16000000
            ? "Exceeds 16 megapixels. Resize before upload."
            : photoWarning(w, h, pixels, canvas.width) ||
              "Check identity and sharpness before sending."),
      );
      setUrl(src);
    };
    image.onerror = () =>
      setMessage("Cannot decode image. Choose a JPEG, PNG or WebP.");
    image.src = src;
    return () => {
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(src);
    };
  }, [file]);
  return (
    <div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(130px,100%),1fr))",
          gap: 8,
        }}
      >
        {[before, url].map((src, i) =>
          src ? (
            <div key={src}>
              <strong>{i ? "After · proposed" : "Before · current"}</strong>
              <PhotoViewer
                src={src}
                label={i ? "Proposed photo" : "Current photo"}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={i ? "Proposed photo" : "Current photo"}
                  style={{ width: "100%", height: 150, objectFit: "contain" }}
                />
              </PhotoViewer>
            </div>
          ) : null,
        )}
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
