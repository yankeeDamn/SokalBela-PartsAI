"use client";
import { useState } from "react";
import { Importer } from "./Importer";
import dynamic from "next/dynamic";
import { isPdf } from "@/modules/digitisation/read-source";

const loading = () => <p role="status">Opening document reader…</p>;
const BulkDigitise = dynamic(
  () => import("./BulkDigitise").then((m) => m.BulkDigitise),
  { loading },
);
const Digitise = dynamic(() => import("./Digitise").then((m) => m.Digitise), {
  loading,
});

export function CatalogueUpload(props: {
  org: string;
  manufacturers: string[];
  categories: string[];
}) {
  const [source, setSource] = useState<File | null>(null);
  if (!source) return <Importer org={props.org} onDocument={setSource} />;
  return (
    <>
      <div className="actions">
        <strong>{source.name}</strong>
        <button
          type="button"
          className="text-link"
          onClick={() => setSource(null)}
        >
          Choose another file
        </button>
      </div>
      {isPdf(source) ? (
        <BulkDigitise {...props} initialFile={source} />
      ) : (
        <Digitise {...props} initialFile={source} />
      )}
    </>
  );
}
