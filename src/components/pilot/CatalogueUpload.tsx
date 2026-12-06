"use client";
import { useState } from "react";
import { Importer } from "./Importer";
import { BulkDigitise } from "./BulkDigitise";
import { Digitise } from "./Digitise";
import { isPdf } from "@/modules/digitisation/read-source";

export function CatalogueUpload(props: {
  org: string;
  manufacturers: string[];
  categories: string[];
}) {
  const [source, setSource] = useState<File | null>(null);
  if (!source)
    return <Importer guided org={props.org} onDocument={setSource} />;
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
        <BulkDigitise guided {...props} initialFile={source} />
      ) : (
        <Digitise guided {...props} initialFile={source} />
      )}
    </>
  );
}
