"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { send } from "./Forms";

type Detector = {
  detect: (image: ImageBitmap) => Promise<{ rawValue: string }[]>;
};
type DetectorConstructor = new () => Detector;

type Match = {
  id: string;
  name: string;
  original_number: string;
  manufacturer: string;
  category: string;
  match: string;
  independently_reviewed?: boolean;
};

type Listing = {
  supplier_name: string;
  region: string;
  availability: string;
  updated_at: string;
};

function SupplierMatches({ part }: { part: string }) {
  const [rows, setRows] = useState<Listing[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function load() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/parts/" + part + "/suppliers", {
        cache: "no-store",
      });
      if (!response.ok) throw Error();
      setRows(await response.json());
    } catch {
      setError("Supplier listings could not be loaded. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div aria-live="polite">
      {rows === null ? (
        <button
          type="button"
          className="button primary"
          disabled={busy}
          onClick={load}
        >
          {busy ? "Loading suppliers…" : "Show matching suppliers"}
        </button>
      ) : rows.length ? (
        <ul>
          {rows.map((r, i) => (
            <li className="supplier-match" key={i}>
              <strong>{r.supplier_name}</strong>
              <p>
                {r.region} · {r.availability}
              </p>
              <small>Updated {r.updated_at.slice(0, 10)}</small>
              <div>
                <Link
                  className="text-link"
                  href={
                    "/operations/?" +
                    new URLSearchParams({
                      part,
                      region: r.region,
                      section: "rfq",
                    }) +
                    "#rfq"
                  }
                >
                  Request quotes in this region
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>No verified supplier listings for this part yet.</p>
      )}
      {error && <p>{error}</p>}
    </div>
  );
}

export function Capture({
  org,
  initialMarking = "",
  brand = "",
  category = "",
}: {
  org?: string;
  initialMarking?: string;
  brand?: string;
  category?: string;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [barcodes, setBarcodes] = useState<string[]>([]);
  const [markings, setMarkings] = useState(initialMarking);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [opening, setOpening] = useState(false);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const active = useRef(false);

  function stopCamera() {
    active.current = false;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCamera(false);
    setOpening(false);
  }

  async function openCamera() {
    if (opening || camera || busy) return;
    setMessage("");
    setOpening(true);
    active.current = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error("Camera access is unavailable. Upload a photo instead.");
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
        audio: false,
      });
      if (!active.current || !video.current) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      video.current.srcObject = next;
      await video.current.play();
      if (active.current) setCamera(true);
    } catch {
      if (active.current) {
        stopCamera();
        setMessage(
          "Camera unavailable or permission denied. Upload a photo instead.",
        );
      }
    } finally {
      setOpening(false);
    }
  }

  function takePhoto() {
    const source = video.current;
    if (!source?.videoWidth || !source.videoHeight || busy) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      1600 / Math.max(source.videoWidth, source.videoHeight),
    );
    canvas.width = Math.round(source.videoWidth * scale);
    canvas.height = Math.round(source.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setMessage("Unable to capture photo. Upload an image instead.");
      return;
    }
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    stopCamera();
    setBusy(true);
    canvas.toBlob(
      (blob) => {
        setBusy(false);
        if (!blob || blob.size > 3_000_000) {
          setMessage("Unable to capture a photo under 3 MB.");
          return;
        }
        setBarcodes([]);
        setFile(new File([blob], "camera.jpg", { type: "image/jpeg" }));
        setMarkings("");
        setMatches(null);
        setMessage(
          "Photo captured. Read markings or barcode to find the part.",
        );
      },
      "image/jpeg",
      0.85,
    );
  }

  async function findMatches() {
    const q = markings.trim();
    if (busy || !q || q.length > 160) return;
    setBusy(true);
    setMatches(null);
    setMessage("");
    try {
      const response = await fetch(
        "/api/v1/parts/search?" +
          new URLSearchParams({ q, brand, ...(category ? { category } : {}) }),
        { cache: "no-store" },
      );
      if (!response.ok) throw Error("Search unavailable. Please try again.");
      setMatches(await response.json());
    } catch {
      setMessage("Search unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    return () => {
      active.current = false;
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        // The ordinary online application remains available.
      });
    }
  }, []);

  async function extract(mode: "ocr" | "barcode") {
    if (!file || busy) return;
    setBusy(true);
    setMessage("");
    setBarcodes([]);
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 16_000_000) {
        throw Error("Choose an image under 16 megapixels.");
      }
      let result = "";
      if (mode === "barcode") {
        const Detector = (
          window as Window & { BarcodeDetector?: DetectorConstructor }
        ).BarcodeDetector;
        if (!Detector) {
          throw Error(
            "Barcode scanning is unavailable here. Enter the number manually or use OCR.",
          );
        }
        const codes = [
          ...new Set(
            (await new Detector().detect(bitmap))
              .map((item) => item.rawValue.trim())
              .filter(Boolean),
          ),
        ];
        if (codes.length > 1) {
          setBarcodes(codes);
          setMarkings("");
          setMatches(null);
          setMessage("Choose the barcode printed on the part you want.");
          return;
        }
        result = codes[0] ?? "";
      } else {
        const { readMarkings } =
          await import("@/modules/digitisation/read-source");
        result = (await readMarkings(file)).text;
      }
      if (!result.trim()) {
        throw Error("No text found. Enter the markings manually.");
      }
      setMarkings(result.trim().slice(0, 1200));
      setMatches(null);
      setMessage(
        "Review the markings. Keep only the part number, then find matching parts.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to read image.",
      );
    } finally {
      bitmap?.close();
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!org || busy || !markings.trim()) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await send(
        "/api/v1/parts/identify",
        { markings: markings.trim() },
        org,
      );
      setMessage("Identification request saved · " + result.id);
      setMarkings("");
      setMatches(null);
      setBarcodes([]);
      setFile(null);
      form.reset();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="task customer-capture" onSubmit={submit}>
      <p>
        Take a clear photo of the part number or barcode, then check the
        extracted text and find matching published parts. Photos stay on your
        device; only confirmed text is sent for search or identification.
      </p>
      <p className="customer-tag">1. Capture or upload</p>
      <div className="actions">
        <button
          type="button"
          className="button primary"
          disabled={busy || opening || camera}
          onClick={() => void openCamera()}
        >
          {opening ? "Opening camera…" : "Open camera"}
        </button>
        {(camera || opening) && (
          <button
            type="button"
            className="button secondary"
            onClick={stopCamera}
          >
            Close camera
          </button>
        )}
      </div>
      <video
        ref={video}
        muted
        playsInline
        autoPlay
        hidden={!camera}
        className="capture-video"
        aria-label="Live camera preview"
      />
      {camera && (
        <button type="button" className="button primary" onClick={takePhoto}>
          Take photo
        </button>
      )}
      <label>
        Upload an image (up to 3 MB)
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy || camera || opening}
          onChange={(event) => {
            const next = event.target.files?.[0] ?? null;
            setBarcodes([]);
            setFile(null);
            setMarkings("");
            setMatches(null);
            setMessage("");
            if (
              next &&
              (next.size > 3_000_000 ||
                !["image/jpeg", "image/png", "image/webp"].includes(next.type))
            ) {
              setMessage("Select a JPEG, PNG or WebP image up to 3 MB.");
              return;
            }
            setFile(next);
          }}
        />
      </label>
      {file && <p>Selected photo: {file.name}</p>}
      <p className="customer-tag" id="capture-barcode">
        2. Read markings or barcode
      </p>
      <div className="actions">
        <button
          type="button"
          className="button secondary"
          disabled={!file || busy || camera || opening}
          onClick={() => void extract("ocr")}
        >
          Read markings (OCR)
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={!file || busy || camera || opening}
          onClick={() => void extract("barcode")}
        >
          Read barcode
        </button>
      </div>
      <p className="customer-tag">3. Confirm and search</p>
      {barcodes.length > 1 && (
        <label>
          Detected barcodes
          <select
            value={barcodes.includes(markings) ? markings : ""}
            disabled={busy}
            onChange={(event) => {
              setMarkings(event.target.value);
              setMatches(null);
            }}
          >
            <option value="">Choose a barcode</option>
            {barcodes.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Confirm part markings
        <textarea
          required
          maxLength={1200}
          value={markings}
          disabled={busy}
          onChange={(event) => {
            setMarkings(event.target.value);
            setMatches(null);
          }}
        />
      </label>
      {markings.trim().length > 160 && (
        <p>
          Keep only the part number or name (up to 160 characters) to search.
        </p>
      )}
      <button
        type="button"
        className="button primary"
        disabled={
          busy ||
          camera ||
          opening ||
          !markings.trim() ||
          markings.trim().length > 160
        }
        onClick={() => void findMatches()}
      >
        Find matching parts
      </button>
      {matches !== null && (
        <section className="capture-matches" aria-live="polite">
          <h3>Possible catalogue matches</h3>
          <p>
            Check the marking, manufacturer and fitment before choosing a part.
          </p>
          {matches.length === 0 && (
            <p>
              No published matches. Correct the marking or request
              identification.
            </p>
          )}
          {matches.map((part) => (
            <article key={part.id} className="workspace-panel">
              <strong>{part.name}</strong>
              <p>
                {part.original_number} · {part.manufacturer} · {part.category}
              </p>
              <p>{part.match}</p>
              <p>
                {part.independently_reviewed
                  ? "Independently reviewed identity"
                  : "Independent identity review not recorded"}
              </p>
              <SupplierMatches part={part.id} />
              <div className="actions">
                <Link
                  className="button secondary"
                  href={"/discover/" + part.id + "/"}
                >
                  Part details and suppliers
                </Link>
                <Link
                  className="text-link"
                  href={"/suppliers/?part=" + part.id}
                >
                  Find verified suppliers
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}
      {org ? (
        <button
          className="button secondary"
          disabled={busy || camera || opening || !markings.trim()}
        >
          {busy ? "Working…" : "Submit identification request"}
        </button>
      ) : (
        <Link
          className="text-link"
          href={
            "/operations/?" +
            new URLSearchParams({
              section: "capture",
              marking: markings.slice(0, 160),
            }) +
            "#capture"
          }
        >
          Sign in to request identification
        </Link>
      )}
      <output aria-live="polite">{message}</output>
      <p>
        Supplier listings show the business name, region and reported
        availability for the part you choose.
      </p>
    </form>
  );
}
